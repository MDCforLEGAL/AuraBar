using System;
using System.Diagnostics;
using System.Runtime.InteropServices;

namespace AuraBar.Services;

/// <summary>
/// Reads and writes the default playback endpoint's master volume through the
/// Windows Core Audio API (IMMDeviceEnumerator → IAudioEndpointVolume).
/// </summary>
internal static class AudioService
{
    private const int ERender = 0;
    private const int EConsole = 0;
    private const int ClsCtxAll = 23;

    private static readonly object Gate = new();

    private static IMMDeviceEnumerator? _enumerator;
    private static IAudioEndpointVolume? _endpoint;
    private static bool _unavailable;

    public static bool IsAvailable
    {
        get
        {
            EnsureEndpoint();
            return _endpoint is not null;
        }
    }

    public static int GetVolume()
    {
        if (!EnsureEndpoint())
        {
            return 50;
        }

        try
        {
            return _endpoint!.GetMasterVolumeLevelScalar(out var level) == 0
                ? (int)Math.Round(level * 100.0)
                : 50;
        }
        catch (Exception ex)
        {
            Debug.WriteLine("AuraBar volume read failed: " + ex.Message);
            return 50;
        }
    }

    public static void SetVolume(int percent)
    {
        if (!EnsureEndpoint())
        {
            return;
        }

        try
        {
            var scalar = (float)Math.Clamp(percent, 0, 100) / 100f;
            _endpoint!.SetMasterVolumeLevelScalar(scalar, IntPtr.Zero);
            _endpoint.SetMute(scalar <= 0.001f, IntPtr.Zero);
        }
        catch (Exception ex)
        {
            Debug.WriteLine("AuraBar volume write failed: " + ex.Message);
        }
    }

    public static bool GetMute()
    {
        if (!EnsureEndpoint())
        {
            return false;
        }

        try
        {
            return _endpoint!.GetMute(out var muted) == 0 && muted;
        }
        catch (Exception)
        {
            return false;
        }
    }

    public static void SetMute(bool muted)
    {
        if (!EnsureEndpoint())
        {
            return;
        }

        try
        {
            _endpoint!.SetMute(muted, IntPtr.Zero);
        }
        catch (Exception ex)
        {
            Debug.WriteLine("AuraBar mute failed: " + ex.Message);
        }
    }

    private static bool EnsureEndpoint()
    {
        lock (Gate)
        {
            if (_endpoint is not null)
            {
                return true;
            }

            if (_unavailable)
            {
                return false;
            }

            try
            {
                _enumerator ??= (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();

                if (_enumerator.GetDefaultAudioEndpoint(ERender, EConsole, out var device) != 0 ||
                    device is null)
                {
                    _unavailable = true;
                    return false;
                }

                var iid = typeof(IAudioEndpointVolume).GUID;
                var activated = device.Activate(ref iid, ClsCtxAll, IntPtr.Zero, out var instance);

                Marshal.ReleaseComObject(device);

                if (activated != 0 || instance is null)
                {
                    _unavailable = true;
                    return false;
                }

                _endpoint = (IAudioEndpointVolume)instance;
                return true;
            }
            catch (Exception ex)
            {
                Debug.WriteLine("AuraBar audio initialisation failed: " + ex.Message);
                _unavailable = true;
                return false;
            }
        }
    }

    [ComImport]
    [Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    private class MMDeviceEnumeratorComObject
    {
    }

    [ComImport]
    [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDeviceEnumerator
    {
        [PreserveSig]
        int EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);

        [PreserveSig]
        int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);

        [PreserveSig]
        int GetDevice(string id, out IMMDevice device);

        [PreserveSig]
        int RegisterEndpointNotificationCallback(IntPtr client);

        [PreserveSig]
        int UnregisterEndpointNotificationCallback(IntPtr client);
    }

    [ComImport]
    [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDeviceCollection
    {
        [PreserveSig]
        int GetCount(out uint count);

        [PreserveSig]
        int Item(uint index, out IMMDevice device);
    }

    [ComImport]
    [Guid("D666063F-1587-4E43-81F1-B948E807363F")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDevice
    {
        [PreserveSig]
        int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, out object? instance);

        [PreserveSig]
        int OpenPropertyStore(int access, out IntPtr properties);

        [PreserveSig]
        int GetId(out IntPtr id);

        [PreserveSig]
        int GetState(out int state);
    }

    [ComImport]
    [Guid("5CDF2C82-841E-4546-9722-0CF74078229A")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioEndpointVolume
    {
        [PreserveSig]
        int RegisterControlChangeNotify(IntPtr notify);

        [PreserveSig]
        int UnregisterControlChangeNotify(IntPtr notify);

        [PreserveSig]
        int GetChannelCount(out uint count);

        [PreserveSig]
        int SetMasterVolumeLevel(float level, IntPtr eventContext);

        [PreserveSig]
        int SetMasterVolumeLevelScalar(float level, IntPtr eventContext);

        [PreserveSig]
        int GetMasterVolumeLevel(out float level);

        [PreserveSig]
        int GetMasterVolumeLevelScalar(out float level);

        [PreserveSig]
        int SetChannelVolumeLevel(uint channel, float level, IntPtr eventContext);

        [PreserveSig]
        int SetChannelVolumeLevelScalar(uint channel, float level, IntPtr eventContext);

        [PreserveSig]
        int GetChannelVolumeLevel(uint channel, out float level);

        [PreserveSig]
        int GetChannelVolumeLevelScalar(uint channel, out float level);

        [PreserveSig]
        int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, IntPtr eventContext);

        [PreserveSig]
        int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);

        [PreserveSig]
        int GetVolumeStepInfo(out uint step, out uint stepCount);

        [PreserveSig]
        int VolumeStepUp(IntPtr eventContext);

        [PreserveSig]
        int VolumeStepDown(IntPtr eventContext);

        [PreserveSig]
        int QueryHardwareSupport(out uint mask);

        [PreserveSig]
        int GetVolumeRange(out float min, out float max, out float increment);
    }
}
