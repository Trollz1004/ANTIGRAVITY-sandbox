// WindowBridge: the only part of Mission OS that calls Windows directly.
//
// It reads one line of JSON per request on standard input and writes one line
// per reply on standard output. "rid" numbers the request; "id" names a window. It knows seven requests and nothing else:
//   list, icon, thumb, focus, open, close, listen.
// There is no request that runs text, types keys into another app or ends a
// process. "open" starts only what the helper passes from the owner's own
// list. "close" asks the window politely (WM_CLOSE), so an app can still ask
// about unsaved work.
//
// Built with the C# 5 compiler that ships inside Windows, so keep to C# 5:
// no string interpolation, no "?.", no "out var", no expression bodies.

using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
#if !NOSPEECH
using System.Speech.Recognition;
#endif

internal static class WindowBridge
{
    // ---- Windows calls -------------------------------------------------

    private delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);

    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr parent, EnumWindowsProc callback, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool IsWindow(IntPtr hwnd);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int max);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowTextLength(IntPtr hwnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr hwnd, StringBuilder text, int max);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);
    [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr hwnd, uint command);
    [DllImport("user32.dll")] private static extern IntPtr GetAncestor(IntPtr hwnd, uint flags);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] private static extern IntPtr GetWindowLongPtr64(IntPtr hwnd, int index);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] private static extern int GetWindowLong32(IntPtr hwnd, int index);
    [DllImport("user32.dll", EntryPoint = "GetClassLongPtrW")] private static extern IntPtr GetClassLongPtr64(IntPtr hwnd, int index);
    [DllImport("user32.dll", EntryPoint = "GetClassLongW")] private static extern uint GetClassLong32(IntPtr hwnd, int index);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] private static extern bool ShowWindowAsync(IntPtr hwnd, int command);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
    [DllImport("user32.dll")] private static extern bool PrintWindow(IntPtr hwnd, IntPtr hdc, uint flags);
    [DllImport("user32.dll")] private static extern bool PostMessage(IntPtr hwnd, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool IsHungAppWindow(IntPtr hwnd);
    [DllImport("user32.dll")] private static extern IntPtr SendMessageTimeout(IntPtr hwnd, uint message, IntPtr wParam, IntPtr lParam, uint flags, uint timeoutMs, out IntPtr result);
    [DllImport("user32.dll")] private static extern uint SendInput(uint count, INPUT[] inputs, int size);
    [DllImport("user32.dll")] private static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] private static extern bool DestroyIcon(IntPtr icon);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern uint PrivateExtractIcons(string file, int index, int cx, int cy, IntPtr[] icons, uint[] ids, uint count, uint flags);
    [DllImport("dwmapi.dll")] private static extern int DwmGetWindowAttribute(IntPtr hwnd, int attribute, out int value, int size);
    [DllImport("kernel32.dll")] private static extern IntPtr OpenProcess(uint access, bool inherit, uint processId);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern bool QueryFullProcessImageName(IntPtr process, uint flags, StringBuilder path, ref uint size);

    [StructLayout(LayoutKind.Sequential)]
    private struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

    [StructLayout(LayoutKind.Sequential)]
    private struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint flags; public uint time; public IntPtr extra; }

    [StructLayout(LayoutKind.Sequential)]
    private struct INPUT { public uint type; public MOUSEINPUT mouse; }

    private const int GWL_EXSTYLE = -20;
    private const int GCLP_HICON = -14;
    private const long WS_EX_TOOLWINDOW = 0x80L;
    private const long WS_EX_TOPMOST = 0x8L;
    private const long WS_EX_APPWINDOW = 0x40000L;
    private const uint GW_OWNER = 4;
    private const uint GA_ROOTOWNER = 3;
    private const int DWMWA_CLOAKED = 14;
    private const int SW_RESTORE = 9;
    private const uint WM_CLOSE = 0x0010;
    private const uint WM_GETICON = 0x007F;
    private const uint PW_RENDERFULLCONTENT = 2;
    private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
    private const uint SMTO_ABORTIFHUNG = 0x0002;

    private static readonly object OutputLock = new object();
    private static readonly JavaScriptSerializer Json = NewSerializer();
    private static TextWriter Output;

    private static JavaScriptSerializer NewSerializer()
    {
        JavaScriptSerializer serializer = new JavaScriptSerializer();
        serializer.MaxJsonLength = 32 * 1024 * 1024;
        return serializer;
    }

    // ---- Main loop -----------------------------------------------------

    private static int Main()
    {
        SetProcessDPIAware();
        UTF8Encoding utf8 = new UTF8Encoding(false);
        Output = new StreamWriter(Console.OpenStandardOutput(), utf8);
        TextReader input = new StreamReader(Console.OpenStandardInput(), utf8);

        string line;
        while ((line = input.ReadLine()) != null)
        {
            if (line.Trim().Length == 0) continue;
            Dictionary<string, object> reply = new Dictionary<string, object>();
            object rid = null;
            try
            {
                Dictionary<string, object> request = Json.Deserialize<Dictionary<string, object>>(line);
                request.TryGetValue("rid", out rid);
                Handle(request, reply);
                reply["ok"] = true;
            }
            catch (Exception error)
            {
                reply.Clear();
                reply["ok"] = false;
                reply["error"] = error.Message;
            }
            reply["rid"] = rid;
            Write(reply);
        }
        StopListening();
        return 0;
    }

    private static void Write(Dictionary<string, object> message)
    {
        string text = Json.Serialize(message);
        lock (OutputLock)
        {
            Output.WriteLine(text);
            Output.Flush();
        }
    }

    private static void Handle(Dictionary<string, object> request, Dictionary<string, object> reply)
    {
        string op = Convert.ToString(request["op"], CultureInfo.InvariantCulture);
        switch (op)
        {
            case "list":
                reply["windows"] = ListWindows();
                return;
            case "icon":
                SendIcon(Listed(request), reply);
                return;
            case "thumb":
                SendThumb(Listed(request), IntOr(request, "width", 640), reply);
                return;
            case "focus":
                Focus(Listed(request), reply);
                return;
            case "close":
                // Windows can refuse to pass the request on, for one to a program run as administrator.
                if (!PostMessage(Listed(request), WM_CLOSE, IntPtr.Zero, IntPtr.Zero))
                    throw new InvalidOperationException("Windows did not pass the close request to that window.");
                return;
            case "open":
                Open(request);
                return;
            case "listen":
                Listen(request, reply);
                return;
            default:
                throw new InvalidOperationException("Unknown request.");
        }
    }

    private static int IntOr(Dictionary<string, object> request, string key, int fallback)
    {
        object value;
        if (!request.TryGetValue(key, out value) || value == null) return fallback;
        return Convert.ToInt32(value, CultureInfo.InvariantCulture);
    }

    // ---- Listing -------------------------------------------------------

    private static long ExStyle(IntPtr hwnd)
    {
        return IntPtr.Size == 8 ? GetWindowLongPtr64(hwnd, GWL_EXSTYLE).ToInt64() : (long)GetWindowLong32(hwnd, GWL_EXSTYLE);
    }

    /// The same windows a person sees when switching apps: visible, titled,
    /// top-level, not a tool palette and not one of Windows' hidden app shells.
    private static bool IsSwitchable(IntPtr hwnd)
    {
        if (!IsWindowVisible(hwnd)) return false;
        if (GetWindowTextLength(hwnd) == 0) return false;
        long style = ExStyle(hwnd);
        bool appWindow = (style & WS_EX_APPWINDOW) != 0;
        if ((style & WS_EX_TOOLWINDOW) != 0 && !appWindow) return false;
        if (GetWindow(hwnd, GW_OWNER) != IntPtr.Zero && !appWindow) return false;
        int cloaked;
        if (DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, out cloaked, sizeof(int)) == 0 && cloaked != 0) return false;
        StringBuilder name = new StringBuilder(128);
        GetClassName(hwnd, name, name.Capacity);
        string cls = name.ToString();
        if (cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd") return false;
        return true;
    }

    private static List<IntPtr> Switchable()
    {
        List<IntPtr> found = new List<IntPtr>();
        EnumWindows(delegate(IntPtr hwnd, IntPtr unused)
        {
            if (IsSwitchable(hwnd)) found.Add(hwnd);
            return true;
        }, IntPtr.Zero);
        return found;
    }

    /// Every acting request names a window by number. It must be one this
    /// program would list itself, so a made-up number can reach nothing else.
    private static IntPtr Listed(Dictionary<string, object> request)
    {
        long wanted = Convert.ToInt64(request["id"], CultureInfo.InvariantCulture);
        IntPtr hwnd = new IntPtr(wanted);
        if (!IsWindow(hwnd) || !IsSwitchable(hwnd)) throw new InvalidOperationException("That window is gone.");
        return hwnd;
    }

    private static string Title(IntPtr hwnd)
    {
        StringBuilder text = new StringBuilder(GetWindowTextLength(hwnd) + 2);
        GetWindowText(hwnd, text, text.Capacity);
        return text.ToString();
    }

    private static uint ProcessIdOf(IntPtr hwnd)
    {
        uint pid;
        GetWindowThreadProcessId(hwnd, out pid);
        return pid;
    }

    /// Store apps sit inside a shared frame program. The real app owns a
    /// child window, so look there for the program that matters.
    private static uint RealProcessId(IntPtr hwnd)
    {
        uint pid = ProcessIdOf(hwnd);
        StringBuilder name = new StringBuilder(128);
        GetClassName(hwnd, name, name.Capacity);
        if (name.ToString() != "ApplicationFrameWindow") return pid;
        uint inner = 0;
        EnumChildWindows(hwnd, delegate(IntPtr child, IntPtr unused)
        {
            uint childPid = ProcessIdOf(child);
            if (childPid != pid) { inner = childPid; return false; }
            return true;
        }, IntPtr.Zero);
        // A minimized Store app lets go of its inner window. Remember which program it was.
        long key = hwnd.ToInt64();
        if (inner != 0) { FrameInner[key] = inner; return inner; }
        uint known;
        return FrameInner.TryGetValue(key, out known) ? known : pid;
    }

    private static readonly Dictionary<long, uint> FrameInner = new Dictionary<long, uint>();

    private static string ProcessPath(uint pid)
    {
        IntPtr handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
        if (handle == IntPtr.Zero) return "";
        try
        {
            StringBuilder path = new StringBuilder(1024);
            uint size = (uint)path.Capacity;
            return QueryFullProcessImageName(handle, 0, path, ref size) ? path.ToString() : "";
        }
        finally
        {
            CloseHandle(handle);
        }
    }

    private static ArrayList ListWindows()
    {
        IntPtr front = GetForegroundWindow();
        IntPtr frontRoot = front == IntPtr.Zero ? IntPtr.Zero : GetAncestor(front, GA_ROOTOWNER);
        ArrayList result = new ArrayList();
        List<IntPtr> open = Switchable();
        // Forget the Store app frames that are gone, so a new window with an old number starts clean.
        foreach (long key in new List<long>(FrameInner.Keys))
        {
            if (!open.Contains(new IntPtr(key))) FrameInner.Remove(key);
        }
        foreach (IntPtr hwnd in open)
        {
            string path = ProcessPath(RealProcessId(hwnd));
            string description = "";
            try
            {
                if (path.Length > 0) description = FileVersionInfo.GetVersionInfo(path).FileDescription ?? "";
            }
            catch (Exception) { }
            Dictionary<string, object> item = new Dictionary<string, object>();
            item["id"] = hwnd.ToInt64();
            item["title"] = Title(hwnd);
            // Only the program's file name leaves this function, never its folder.
            item["process"] = path.Length > 0 ? Path.GetFileNameWithoutExtension(path) : "";
            item["description"] = description;
            // The program that owns the window itself, which stays the same for as long as the window lives.
            item["pid"] = (long)ProcessIdOf(hwnd);
            // Kept above every other window. The floating ON AIR sign is one, and is told apart by it.
            item["topmost"] = (ExStyle(hwnd) & WS_EX_TOPMOST) != 0;
            item["minimized"] = IsIconic(hwnd);
            item["front"] = hwnd == front || hwnd == frontRoot;
            result.Add(item);
        }
        return result;
    }

    // ---- Pictures ------------------------------------------------------

    private static void SendIcon(IntPtr hwnd, Dictionary<string, object> reply)
    {
        IntPtr handle = IntPtr.Zero;
        bool owned = false;
        string path = ProcessPath(RealProcessId(hwnd));
        if (path.Length > 0)
        {
            IntPtr[] icons = new IntPtr[1];
            uint[] ids = new uint[1];
            if (PrivateExtractIcons(path, 0, 128, 128, icons, ids, 1, 0) > 0 && icons[0] != IntPtr.Zero)
            {
                handle = icons[0];
                owned = true;
            }
        }
        if (handle == IntPtr.Zero)
        {
            IntPtr answer;
            SendMessageTimeout(hwnd, WM_GETICON, new IntPtr(1), IntPtr.Zero, SMTO_ABORTIFHUNG, 200, out answer);
            handle = answer;
        }
        if (handle == IntPtr.Zero)
        {
            handle = IntPtr.Size == 8 ? GetClassLongPtr64(hwnd, GCLP_HICON) : new IntPtr((long)GetClassLong32(hwnd, GCLP_HICON));
        }
        if (handle == IntPtr.Zero) return;
        try
        {
            using (Icon icon = System.Drawing.Icon.FromHandle(handle))
            using (Bitmap bitmap = icon.ToBitmap())
            using (MemoryStream stream = new MemoryStream())
            {
                bitmap.Save(stream, ImageFormat.Png);
                reply["type"] = "image/png";
                reply["data"] = Convert.ToBase64String(stream.ToArray());
            }
        }
        finally
        {
            if (owned) DestroyIcon(handle);
        }
    }

    // Taking a picture waits on the other app. It runs on its own thread, so a
    // frozen app can cost a picture but never a switch, a close or the microphone.
    private const int CAPTURE_WAIT_MS = 2500;
    private static int CaptureBusy; // 1 while a picture thread has not come back

    private static void SendThumb(IntPtr hwnd, int width, Dictionary<string, object> reply)
    {
        if (IsIconic(hwnd)) return; // A minimized window has no picture; the page shows its icon.
        if (IsHungAppWindow(hwnd)) return;
        if (Interlocked.CompareExchange(ref CaptureBusy, 1, 0) != 0) return; // An earlier picture is still stuck.
        string[] picture = new string[1];
        Thread worker = new Thread(delegate()
        {
            try { picture[0] = Capture(hwnd, width); }
            catch (Exception) { }
            finally { Interlocked.Exchange(ref CaptureBusy, 0); }
        });
        worker.IsBackground = true; // A stuck picture must not keep the program alive.
        worker.Start();
        if (!worker.Join(CAPTURE_WAIT_MS)) return;
        if (picture[0] == null) return;
        reply["type"] = "image/jpeg";
        reply["data"] = picture[0];
    }

    /** The window's picture as base64 JPEG, or null. */
    private static string Capture(IntPtr hwnd, int width)
    {
        RECT rect;
        if (!GetWindowRect(hwnd, out rect)) return null;
        int w = rect.Right - rect.Left;
        int h = rect.Bottom - rect.Top;
        if (w < 16 || h < 16 || w > 16000 || h > 16000) return null;
        width = Math.Max(160, Math.Min(960, width));
        int outW = Math.Min(width, w);
        int outH = Math.Max(1, (int)((long)h * outW / w));

        using (Bitmap full = new Bitmap(w, h, PixelFormat.Format32bppArgb))
        {
            bool drawn;
            using (Graphics g = Graphics.FromImage(full))
            {
                IntPtr hdc = g.GetHdc();
                try { drawn = PrintWindow(hwnd, hdc, PW_RENDERFULLCONTENT); }
                finally { g.ReleaseHdc(hdc); }
            }
            if (!drawn) return null;
            using (Bitmap small = new Bitmap(outW, outH, PixelFormat.Format24bppRgb))
            {
                using (Graphics g = Graphics.FromImage(small))
                {
                    g.InterpolationMode = InterpolationMode.HighQualityBilinear;
                    g.DrawImage(full, 0, 0, outW, outH);
                }
                using (MemoryStream stream = new MemoryStream())
                {
                    ImageCodecInfo jpeg = null;
                    foreach (ImageCodecInfo codec in ImageCodecInfo.GetImageEncoders())
                    {
                        if (codec.FormatID == ImageFormat.Jpeg.Guid) jpeg = codec;
                    }
                    EncoderParameters quality = new EncoderParameters(1);
                    quality.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 72L);
                    small.Save(stream, jpeg, quality);
                    return Convert.ToBase64String(stream.ToArray());
                }
            }
        }
    }

    // ---- Acting --------------------------------------------------------

    private static bool IsFront(IntPtr hwnd)
    {
        IntPtr front = GetForegroundWindow();
        if (front == hwnd) return true;
        return front != IntPtr.Zero && GetAncestor(front, GA_ROOTOWNER) == hwnd;
    }

    private static void Focus(IntPtr hwnd, Dictionary<string, object> reply)
    {
        if (IsIconic(hwnd))
        {
            // The plain call waits for the app to answer, and a frozen app never does.
            // This one only posts the request; then wait a short, fixed time for it.
            ShowWindowAsync(hwnd, SW_RESTORE);
            for (int waited = 0; waited < 600 && IsIconic(hwnd); waited += 30) Thread.Sleep(30);
        }
        SetForegroundWindow(hwnd);
        Thread.Sleep(120);
        string how = "direct";
        if (!IsFront(hwnd))
        {
            // Windows lets a program bring a window forward only if that program
            // received the last input. An empty input event (no key, no movement)
            // satisfies the rule. Microsoft's own PowerToys does the same.
            INPUT[] nothing = new INPUT[1];
            nothing[0].type = 0;
            SendInput(1, nothing, Marshal.SizeOf(typeof(INPUT)));
            SetForegroundWindow(hwnd);
            Thread.Sleep(280);
            how = "after-empty-input";
        }
        // The answer is what is really in front now, not what the call returned.
        // A window that stayed minimized is not in front, whatever Windows calls active.
        reply["front"] = IsFront(hwnd) && !IsIconic(hwnd);
        reply["how"] = how;
    }

    private static void Open(Dictionary<string, object> request)
    {
        Dictionary<string, object> run = request["run"] as Dictionary<string, object>;
        if (run == null) throw new InvalidOperationException("Nothing to open.");
        string kind = Convert.ToString(run["kind"], CultureInfo.InvariantCulture);
        ProcessStartInfo start = new ProcessStartInfo();
        start.UseShellExecute = true; // Windows finds the app the way the Start menu does. Never elevated.
        if (kind == "uri")
        {
            string uri = Convert.ToString(run["uri"], CultureInfo.InvariantCulture);
            if (!(uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
                || uri.StartsWith("claude:", StringComparison.OrdinalIgnoreCase)
                || uri.StartsWith("ms-settings:", StringComparison.OrdinalIgnoreCase)))
            {
                throw new InvalidOperationException("That kind of address is not allowed.");
            }
            start.FileName = uri;
        }
        else if (kind == "exe")
        {
            start.FileName = Convert.ToString(run["file"], CultureInfo.InvariantCulture);
            object args;
            if (run.TryGetValue("args", out args) && args is IEnumerable && !(args is string))
            {
                List<string> quoted = new List<string>();
                foreach (object arg in (IEnumerable)args)
                {
                    string text = Convert.ToString(arg, CultureInfo.InvariantCulture);
                    if (text.IndexOf('"') >= 0) throw new InvalidOperationException("An argument may not hold a quote mark.");
                    quoted.Add("\"" + text + "\"");
                }
                start.Arguments = string.Join(" ", quoted.ToArray());
            }
        }
        else
        {
            throw new InvalidOperationException("Unknown kind of app.");
        }
        using (Process.Start(start)) { }
    }

    // ---- Listening -----------------------------------------------------
    // The speech engine built into Windows, on this PC, with no network. It is
    // given a fixed grammar: a wake word, a verb, and a name from the list.
    // It cannot return any sentence outside that grammar.

#if NOSPEECH
    private static void Listen(Dictionary<string, object> request, Dictionary<string, object> reply)
    {
        reply["listening"] = false;
        reply["why"] = "This PC's speech library was not found.";
    }

    private static void StopListening() { }
#else
    private static SpeechRecognitionEngine Engine;
    private static bool Listening;
    private static Grammar Waiting;
    private static readonly object SpeechLock = new object();

    private static string[] Words(Dictionary<string, object> grammar, string key)
    {
        List<string> words = new List<string>();
        object value;
        if (grammar.TryGetValue(key, out value) && value is IEnumerable && !(value is string))
        {
            foreach (object word in (IEnumerable)value)
            {
                string text = Convert.ToString(word, CultureInfo.InvariantCulture).Trim();
                if (text.Length > 0 && text.Length <= 80) words.Add(text);
            }
        }
        return words.ToArray();
    }

    private static Grammar BuildGrammar(Dictionary<string, object> spec, CultureInfo culture)
    {
        string[] wake = Words(spec, "wake");
        string[] verbs = Words(spec, "verbs");
        string[] names = Words(spec, "names");
        string[] whole = Words(spec, "fixed");
        if (wake.Length == 0) throw new InvalidOperationException("The grammar needs a wake word.");

        List<GrammarBuilder> shapes = new List<GrammarBuilder>();
        if (verbs.Length > 0 && names.Length > 0)
        {
            GrammarBuilder act = new GrammarBuilder();
            act.Culture = culture;
            act.Append(new Choices(wake));
            act.Append(new Choices(verbs));
            act.Append(new Choices(names));
            shapes.Add(act);
        }
        if (whole.Length > 0)
        {
            GrammarBuilder say = new GrammarBuilder();
            say.Culture = culture;
            say.Append(new Choices(wake));
            say.Append(new Choices(whole));
            shapes.Add(say);
        }
        if (shapes.Count == 0) throw new InvalidOperationException("The grammar is empty.");
        GrammarBuilder all = new GrammarBuilder(new Choices(shapes.ToArray()));
        all.Culture = culture;
        return new Grammar(all);
    }

    private static SpeechRecognitionEngine NewEngine()
    {
        foreach (RecognizerInfo info in SpeechRecognitionEngine.InstalledRecognizers())
        {
            if (info.Culture.Name == "en-US") return new SpeechRecognitionEngine(info);
        }
        foreach (RecognizerInfo info in SpeechRecognitionEngine.InstalledRecognizers())
        {
            if (info.Culture.TwoLetterISOLanguageName == "en") return new SpeechRecognitionEngine(info);
        }
        throw new InvalidOperationException("Windows has no English speech recognizer installed.");
    }

    private static void Listen(Dictionary<string, object> request, Dictionary<string, object> reply)
    {
        object on;
        bool wanted = request.TryGetValue("on", out on) && on is bool && (bool)on;
        // An engine is given up under the lock and shut down after it. Shutting it
        // down waits for its events, and an event that wants the lock would wait for us.
        SpeechRecognitionEngine old = null;
        lock (SpeechLock)
        {
            if (!wanted)
            {
                old = TakeEngine();
                reply["listening"] = false;
            }
            else
            {
                Dictionary<string, object> spec = request["grammar"] as Dictionary<string, object>;
                if (spec == null) throw new InvalidOperationException("The grammar is missing.");
                try
                {
                    if (Engine == null)
                    {
                        Engine = NewEngine();
                        Engine.SetInputToDefaultAudioDevice();
                        Engine.SpeechRecognized += OnRecognized;
                        Engine.RecognizerUpdateReached += OnUpdateReached;
                        Engine.RecognizeCompleted += OnCompleted;
                    }
                    Grammar grammar = BuildGrammar(spec, Engine.RecognizerInfo.Culture);
                    if (Listening)
                    {
                        // Swap the list of names without missing a word.
                        Waiting = grammar;
                        Engine.RequestRecognizerUpdate();
                    }
                    else
                    {
                        Engine.UnloadAllGrammars();
                        Engine.LoadGrammar(grammar);
                        Engine.RecognizeAsync(RecognizeMode.Multiple);
                        Listening = true;
                    }
                    reply["listening"] = true;
                }
                catch (Exception error)
                {
                    old = TakeEngine();
                    reply["listening"] = false;
                    reply["why"] = "The microphone could not start: " + error.Message;
                }
            }
        }
        Retire(old);
    }

    // Listening ended by itself, for one when the microphone was unplugged.
    private static void OnCompleted(object sender, RecognizeCompletedEventArgs e)
    {
        lock (SpeechLock)
        {
            if (!object.ReferenceEquals(sender, Engine) || !Listening) return;
            Listening = false;
            Waiting = null;
        }
        Dictionary<string, object> lost = new Dictionary<string, object>();
        lost["event"] = "mic-lost";
        Write(lost);
    }

    private static void OnUpdateReached(object sender, RecognizerUpdateReachedEventArgs e)
    {
        lock (SpeechLock)
        {
            if (Engine == null || Waiting == null) return;
            Engine.UnloadAllGrammars();
            Engine.LoadGrammar(Waiting);
            Waiting = null;
        }
    }

    private static void OnRecognized(object sender, SpeechRecognizedEventArgs e)
    {
        Dictionary<string, object> heard = new Dictionary<string, object>();
        heard["event"] = "heard";
        heard["text"] = e.Result.Text;
        heard["confidence"] = e.Result.Confidence;
        Write(heard);
    }

    /** Call with SpeechLock held. The caller shuts the returned engine down after the lock. */
    private static SpeechRecognitionEngine TakeEngine()
    {
        SpeechRecognitionEngine taken = Engine;
        Engine = null;
        Listening = false;
        Waiting = null;
        return taken;
    }

    /** Call without SpeechLock. */
    private static void Retire(SpeechRecognitionEngine engine)
    {
        if (engine == null) return;
        try { engine.RecognizeAsyncCancel(); } catch (Exception) { }
        try { engine.Dispose(); } catch (Exception) { }
    }

    private static void StopListening()
    {
        SpeechRecognitionEngine old;
        lock (SpeechLock)
        {
            old = TakeEngine();
        }
        Retire(old);
    }
#endif
}
