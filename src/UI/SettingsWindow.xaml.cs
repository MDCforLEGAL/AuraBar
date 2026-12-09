using System;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using AuraBar.Core;
using AuraBar.Models;
using AuraBar.Services;
using AuraBar.ViewModels;

namespace AuraBar.UI;

/// <summary>
/// Spacious dedicated configuration window with a sidebar of focused pages. Everything writes
/// straight into <see cref="MainViewModel"/>/<see cref="SettingsService"/>, so changes apply live
/// and are persisted to config.json.
/// </summary>
public partial class SettingsWindow : Window
{
    private readonly MainViewModel _viewModel;
    private readonly SettingsService _settingsService;
    private readonly Dictionary<string, string> _pendingKeybinds = new();
    private bool _loading = true;

    public SettingsWindow(MainViewModel viewModel, SettingsService settingsService)
    {
        _viewModel = viewModel;
        _settingsService = settingsService;

        InitializeComponent();
        DataContext = viewModel;

        Seed();
        _loading = false;
    }

    private void Seed()
    {
        var settings = _settingsService.Current;

        SelectByTag(ThemeBox, settings.GlassMode);
        SelectByTag(LiquidPresetBox, settings.LiquidPreset);
        SelectByTag(ShapeBox, settings.NotchShape);
        SelectByTag(SizeBox, settings.NotchSize);
        SelectByTag(PersonalityBox, settings.MascotPersonality);

        OpacitySlider.Value = Math.Round(settings.BackgroundOpacity * 100);
        OpacityText.Text = Math.Round(settings.BackgroundOpacity * 100) + "%";

        KeyChat.Text = settings.Keybinds.ToggleChat;
        KeyCapture.Text = settings.Keybinds.CaptureSelection;
        KeyVoice.Text = settings.Keybinds.ToggleVoice;
        KeyNotch.Text = settings.Keybinds.ToggleNotch;

        _pendingKeybinds[HotkeyActions.ToggleChat] = settings.Keybinds.ToggleChat;
        _pendingKeybinds[HotkeyActions.CaptureSelection] = settings.Keybinds.CaptureSelection;
        _pendingKeybinds[HotkeyActions.ToggleVoice] = settings.Keybinds.ToggleVoice;
        _pendingKeybinds[HotkeyActions.ToggleNotch] = settings.Keybinds.ToggleNotch;

        VersionText.Text = _viewModel.AppVersionText;
        KeybindStatus.Text = "Changes are applied when you press Apply shortcuts.";
    }

    private static void SelectByTag(ComboBox box, string tag)
    {
        foreach (var item in box.Items)
        {
            if (item is ComboBoxItem { Tag: string value } && value == tag)
            {
                box.SelectedItem = item;
                return;
            }
        }
    }

    private void OnHeaderDrag(object sender, MouseButtonEventArgs e)
    {
        if (e.ButtonState == MouseButtonState.Pressed)
        {
            DragMove();
        }
    }

    private void OnMinimise(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    private void OnHide(object sender, RoutedEventArgs e) => Hide();

    private void OnNavChanged(object sender, SelectionChangedEventArgs e)
    {
        if (PageGeneral is null)
        {
            return;
        }

        var index = Nav.SelectedIndex;

        PageGeneral.Visibility = index == 0 ? Visibility.Visible : Visibility.Collapsed;
        PageAppearance.Visibility = index == 1 ? Visibility.Visible : Visibility.Collapsed;
        PageProviders.Visibility = index == 2 ? Visibility.Visible : Visibility.Collapsed;
        PageKeybinds.Visibility = index == 3 ? Visibility.Visible : Visibility.Collapsed;
        PageVoice.Visibility = index == 4 ? Visibility.Visible : Visibility.Collapsed;
        PageUpdates.Visibility = index == 5 ? Visibility.Visible : Visibility.Collapsed;

        if (index == 2)
        {
            ProfileList.SelectedItem ??= _viewModel.SelectedProfile;
        }

        if (index == 3)
        {
            KeybindStatus.Text = "Changes are applied when you press Apply shortcuts.";
        }
    }

    // ---- Appearance ------------------------------------------------------

    private void OnThemeChanged(object sender, SelectionChangedEventArgs e)
    {
        if (_loading || ThemeBox.SelectedItem is not ComboBoxItem { Tag: string tag })
        {
            return;
        }

        _viewModel.SelectedTheme = tag;
        _viewModel.SaveSettingsCommand.Execute(null);
    }

    private void OnLiquidPresetChanged(object sender, SelectionChangedEventArgs e)
    {
        if (_loading || LiquidPresetBox.SelectedItem is not ComboBoxItem { Tag: string tag })
        {
            return;
        }

        _viewModel.LiquidPreset = tag;
        _viewModel.SaveSettingsCommand.Execute(null);
    }

    private void OnShapeChanged(object sender, SelectionChangedEventArgs e)
    {
        if (_loading || ShapeBox.SelectedItem is not ComboBoxItem { Tag: string tag })
        {
            return;
        }

        if (tag == NotchShapes.Island)
        {
            _viewModel.IsIslandShape = true;
        }
        else
        {
            _viewModel.IsNotchShape = true;
        }
    }

    private void OnSizeChanged(object sender, SelectionChangedEventArgs e)
    {
        if (_loading || SizeBox.SelectedItem is not ComboBoxItem { Tag: string tag })
        {
            return;
        }

        _viewModel.IsCompactSize = tag == NotchSizes.Compact;
        _viewModel.IsNormalSize = tag == NotchSizes.Normal;
        _viewModel.IsWideSize = tag == NotchSizes.Wide;
    }

    private void OnPersonalityChanged(object sender, SelectionChangedEventArgs e)
    {
        if (_loading || PersonalityBox.SelectedItem is not ComboBoxItem { Tag: string tag })
        {
            return;
        }

        _viewModel.IsCalmPersonality = tag == MascotPersonalities.Calm;
        _viewModel.IsPlayfulPersonality = tag == MascotPersonalities.Playful;
        _viewModel.IsChattyPersonality = tag == MascotPersonalities.Chatty;
    }

    private void OnOpacityChanged(object sender, RoutedPropertyChangedEventArgs<double> e)
    {
        if (_loading)
        {
            return;
        }

        OpacityText.Text = Math.Round(e.NewValue) + "%";
        _viewModel.BackgroundOpacity = Math.Round(e.NewValue) / 100.0;
        _viewModel.SaveSettingsCommand.Execute(null);
    }

    private void OnAccentCyber(object sender, RoutedEventArgs e) => _viewModel.IsThemeCyber = true;

    private void OnAccentAmber(object sender, RoutedEventArgs e) => _viewModel.IsThemeAmber = true;

    private void OnAccentDeepSeek(object sender, RoutedEventArgs e) => _viewModel.IsThemeDeepSeek = true;

    private void OnAccentEmerald(object sender, RoutedEventArgs e) => _viewModel.IsThemeEmerald = true;

    private void OnAccentStealth(object sender, RoutedEventArgs e) => _viewModel.IsThemeStealth = true;

    // ---- Providers -------------------------------------------------------

    private void OnAddEndpoint(object sender, RoutedEventArgs e)
    {
        _viewModel.AddProfileCommand.Execute("custom");

        if (_viewModel.Profiles.Count > 0)
        {
            ProfileList.SelectedItem = _viewModel.Profiles[^1];
        }
    }

    private void OnActivateProfile(object sender, RoutedEventArgs e) =>
        _viewModel.ActivateProfileCommand.Execute(ProfileList.SelectedItem as AiProfileItem);

    private void OnRemoveProfile(object sender, RoutedEventArgs e) =>
        _viewModel.RemoveProfileCommand.Execute(ProfileList.SelectedItem as AiProfileItem);

    private void OnKindChanged(object sender, SelectionChangedEventArgs e)
    {
        if (_loading || KindBox.SelectedItem is not ComboBoxItem { Tag: string tag })
        {
            return;
        }

        if (ProfileList.SelectedItem is AiProfileItem item)
        {
            item.Kind = tag == "anthropic" ? AiProfileKind.Anthropic : AiProfileKind.OpenAiCompatible;
        }
    }

    // ---- Keybinds --------------------------------------------------------

    private void OnKeyFocus(object sender, RoutedEventArgs e)
    {
        if (sender is TextBox box)
        {
            box.SelectAll();
        }
    }

    private void OnCaptureKey(object sender, KeyEventArgs e)
    {
        e.Handled = true;

        var key = e.Key == Key.System ? e.SystemKey : e.Key;

        if (key is Key.LeftCtrl or Key.RightCtrl or Key.LeftAlt or Key.RightAlt or
            Key.LeftShift or Key.RightShift or Key.LWin or Key.RWin or Key.None)
        {
            return;
        }

        var gesture = HotkeyGesture.Format(Keyboard.Modifiers, key);

        if (!HotkeyGesture.TryParse(gesture, out var parsed))
        {
            KeybindStatus.Text = "Add Ctrl, Alt, Shift or Win to the shortcut.";
            return;
        }

        if (sender is not TextBox box || box.Tag is not string action)
        {
            return;
        }

        box.Text = parsed.Display;
        _pendingKeybinds[action] = parsed.Display;
        KeybindStatus.Text = parsed.Display + " ready — press Apply shortcuts.";
    }

    private void OnResetKeybinds(object sender, RoutedEventArgs e)
    {
        var defaults = new KeybindSettings();

        _pendingKeybinds[HotkeyActions.ToggleChat] = defaults.ToggleChat;
        _pendingKeybinds[HotkeyActions.CaptureSelection] = defaults.CaptureSelection;
        _pendingKeybinds[HotkeyActions.ToggleVoice] = defaults.ToggleVoice;
        _pendingKeybinds[HotkeyActions.ToggleNotch] = defaults.ToggleNotch;

        KeyChat.Text = defaults.ToggleChat;
        KeyCapture.Text = defaults.CaptureSelection;
        KeyVoice.Text = defaults.ToggleVoice;
        KeyNotch.Text = defaults.ToggleNotch;

        KeybindStatus.Text = "Defaults restored — press Apply shortcuts.";
    }

    private void OnApplyKeybinds(object sender, RoutedEventArgs e)
    {
        var rejects = new List<string>();

        foreach (var pair in _pendingKeybinds)
        {
            if (!_viewModel.ApplyKeybind(pair.Key, pair.Value))
            {
                rejects.Add(pair.Value);
            }
        }

        KeybindStatus.Text = rejects.Count == 0
            ? "Shortcuts saved and re-registered."
            : "Rejected: " + string.Join(", ", rejects);
    }

    // ---- Voice & PC ------------------------------------------------------

    private void OnToggleVoice(object sender, RoutedEventArgs e) =>
        _viewModel.ToggleVoiceCommand.Execute(null);

    private void OnStopVoice(object sender, RoutedEventArgs e) =>
        _viewModel.VoiceControlEnabled = false;

    private async void OnRunCommand(object sender, RoutedEventArgs e)
    {
        await _viewModel.RunPcCommandAsync(CommandInput.Text);
    }

    // ---- Updates ---------------------------------------------------------

    private void OnCheckUpdates(object sender, RoutedEventArgs e) =>
        _viewModel.CheckForUpdatesCommand.Execute(null);

    private void OnInstallUpdate(object sender, RoutedEventArgs e) =>
        _viewModel.InstallUpdateCommand.Execute(null);
}
