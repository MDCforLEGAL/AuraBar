using System;
using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using AuraBar.Core;
using AuraBar.ViewModels;

namespace AuraBar.UI;

/// <summary>
/// Borderless topmost notch positioned at the top-centre of the primary screen. The window
/// springs between the idle notch, hover strip, expanded workspace and update banner.
/// </summary>
public partial class MainWindow : Window
{
    private const double ShellMargin = 10;
    private const double HoverWidth = 500;
    private const double HoverHeight = 78;
    private const double ExpandedWidth = 700;
    private const double ExpandedHeight = 644;
    private const double UpdateWidth = 520;
    private const double UpdateHeight = 178;

    private static readonly TimeSpan ResizeDuration = TimeSpan.FromMilliseconds(320);
    private static readonly TimeSpan FadeDuration = TimeSpan.FromMilliseconds(170);

    private enum BarState
    {
        Idle,
        Hover,
        Expanded,
        Update
    }

    private readonly MainViewModel _viewModel;
    private HotkeyManager? _hotkeys;
    private BarState _state = BarState.Idle;
    private bool _disposed;

    public MainWindow(MainViewModel viewModel)
    {
        _viewModel = viewModel;

        InitializeComponent();

        DataContext = viewModel;

        Width = IdleWindowWidth;
        Height = IdleWindowHeight;

        _viewModel.PropertyChanged += OnViewModelPropertyChanged;
        SizeChanged += OnWindowSizeChanged;
        Loaded += OnWindowLoaded;
        Closed += OnWindowClosed;
    }

    private double IdleWindowWidth => _viewModel.IdleWidth + (ShellMargin * 2);

    private double IdleWindowHeight => _viewModel.IdleHeight + (ShellMargin * 2);

    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);

        var handle = new WindowInteropHelper(this).Handle;
        _hotkeys = new HotkeyManager(handle);

        if (!_hotkeys.TryRegister(NativeMethods.ModAlt, NativeMethods.VkSpace, OnHotkeyPressed))
        {
            _viewModel.StatusMessage = "Alt + Space is already registered by another app.";
        }
    }

    private void OnWindowLoaded(object sender, RoutedEventArgs e)
    {
        Reposition();
        SetState(BarState.Idle, animate: false);
    }

    private void OnWindowSizeChanged(object sender, SizeChangedEventArgs e) => Reposition();

    private void Reposition()
    {
        var workArea = SystemParameters.WorkArea;
        var width = ActualWidth > 0 ? ActualWidth : Width;

        Left = workArea.Left + ((workArea.Width - width) / 2);
        Top = _viewModel.IsNotchAttached
            ? workArea.Top - ShellMargin
            : workArea.Top + 4;
    }

    // The WM_HOTKEY callback is dispatched on the UI thread, so no marshalling is required.
    private async void OnHotkeyPressed()
    {
        try
        {
            if (_state is BarState.Expanded or BarState.Update)
            {
                CollapseToIdle();
                return;
            }

            _viewModel.ActiveTab = NotchTab.Ai;
            await _viewModel.CaptureSelectionAsync();

            SetState(BarState.Expanded);
            Activate();
            FocusPrompt();
        }
        catch (Exception ex)
        {
            _viewModel.StatusMessage = "Hotkey handling failed: " + ex.Message;
        }
    }

    private void FocusPrompt()
    {
        if (_viewModel.ActiveTab != NotchTab.Ai)
        {
            return;
        }

        Dispatcher.BeginInvoke(new Action(() =>
        {
            var prompt = FindVisualChild<TextBox>(AiView);
            prompt?.Focus();
            if (prompt is not null)
            {
                Keyboard.Focus(prompt);
            }
        }));
    }

    private void SetState(BarState state, bool animate = true)
    {
        _state = state;

        var (width, height) = state switch
        {
            BarState.Hover => (HoverWidth, HoverHeight),
            BarState.Expanded => (ExpandedWidth, ExpandedHeight),
            BarState.Update => (UpdateWidth, UpdateHeight),
            _ => (IdleWindowWidth, IdleWindowHeight)
        };

        AnimateWindowSize(width, height, animate);
        FadePanel(IdleView, state == BarState.Idle, animate);
        FadePanel(HoverView, state == BarState.Hover, animate);
        FadePanel(ExpandedView, state == BarState.Expanded, animate);
        FadePanel(UpdateView, state == BarState.Update, animate);
    }

    private void CollapseToIdle()
    {
        if (_state != BarState.Idle)
        {
            SetState(BarState.Idle);
        }

        _viewModel.IsProviderMenuOpen = false;
        _viewModel.StatusMessage = "Ready";

        if (_viewModel.IsUpdateBannerVisible)
        {
            SetState(BarState.Update);
        }
    }

    private void AnimateWindowSize(double width, double height, bool animate)
    {
        if (!animate)
        {
            BeginAnimation(WidthProperty, null);
            BeginAnimation(HeightProperty, null);
            Width = width;
            Height = height;
            Reposition();
            return;
        }

        var easing = new BackEase { Amplitude = 0.16, EasingMode = EasingMode.EaseOut };

        BeginAnimation(WidthProperty, new DoubleAnimation(width, ResizeDuration)
        {
            EasingFunction = easing,
            FillBehavior = FillBehavior.HoldEnd
        });

        BeginAnimation(HeightProperty, new DoubleAnimation(height, ResizeDuration)
        {
            EasingFunction = easing,
            FillBehavior = FillBehavior.HoldEnd
        });
    }

    private static void FadePanel(UIElement panel, bool visible, bool animate)
    {
        panel.IsHitTestVisible = visible;

        if (!animate)
        {
            panel.BeginAnimation(OpacityProperty, null);
            panel.Opacity = visible ? 1 : 0;
            return;
        }

        panel.BeginAnimation(OpacityProperty, new DoubleAnimation(visible ? 1 : 0, FadeDuration)
        {
            EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut },
            FillBehavior = FillBehavior.HoldEnd
        });
    }

    private void OnShellMouseEnter(object sender, MouseEventArgs e)
    {
        if (_state == BarState.Idle)
        {
            SetState(BarState.Hover);
        }
    }

    private void OnShellMouseLeave(object sender, MouseEventArgs e)
    {
        if (_state == BarState.Hover)
        {
            SetState(BarState.Idle);
        }
    }

    private void OnMascotPetted(object? sender, EventArgs e) => _viewModel.PetMascot();

    private void OnProviderChipClick(object sender, RoutedEventArgs e)
    {
        _viewModel.IsProviderMenuOpen = !_viewModel.IsProviderMenuOpen;
    }

    private void OnWindowKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Escape)
        {
            CollapseToIdle();
            e.Handled = true;
        }
    }

    private void OnCloseClick(object sender, RoutedEventArgs e) => CollapseToIdle();

    private void OnDragEnter(object sender, DragEventArgs e) => HandleDrag(e);

    private void OnDragOver(object sender, DragEventArgs e) => HandleDrag(e);

    private void HandleDrag(DragEventArgs e)
    {
        if (e.Data.GetDataPresent(DataFormats.FileDrop))
        {
            e.Effects = DragDropEffects.Copy;

            if (_state is BarState.Idle or BarState.Hover)
            {
                SetState(BarState.Expanded);
            }

            _viewModel.SetDraggingFiles(true);
        }
        else
        {
            e.Effects = DragDropEffects.None;
        }

        e.Handled = true;
    }

    private void OnDragLeave(object sender, DragEventArgs e)
    {
        _viewModel.SetDraggingFiles(false);
    }

    private void OnFileDrop(object sender, DragEventArgs e)
    {
        _viewModel.SetDraggingFiles(false);

        if (e.Data.GetData(DataFormats.FileDrop) is string[] paths && paths.Length > 0)
        {
            _viewModel.AddFiles(paths);
            SetState(BarState.Expanded);
            Activate();
        }

        e.Handled = true;
    }

    private void OnViewModelPropertyChanged(object? sender, PropertyChangedEventArgs e)
    {
        switch (e.PropertyName)
        {
            case nameof(MainViewModel.IsUpdateBannerVisible):
                if (_viewModel.IsUpdateBannerVisible)
                {
                    if (_state is BarState.Idle or BarState.Hover)
                    {
                        SetState(BarState.Update);
                    }
                }
                else if (_state == BarState.Update)
                {
                    SetState(BarState.Idle);
                }

                break;

            case nameof(MainViewModel.IsNotchAttached):
                Reposition();
                break;

            case nameof(MainViewModel.IdleWidth):
            case nameof(MainViewModel.IdleHeight):
                if (_state == BarState.Idle)
                {
                    SetState(BarState.Idle);
                }

                Reposition();
                break;

            case nameof(MainViewModel.ActiveTab):
                if (_state == BarState.Expanded && _viewModel.ActiveTab == NotchTab.Ai)
                {
                    FocusPrompt();
                }

                break;
        }
    }

    private static T? FindVisualChild<T>(DependencyObject parent) where T : DependencyObject
    {
        var count = VisualTreeHelper.GetChildrenCount(parent);

        for (var index = 0; index < count; index++)
        {
            var child = VisualTreeHelper.GetChild(parent, index);

            if (child is T typed)
            {
                return typed;
            }

            var nested = FindVisualChild<T>(child);
            if (nested is not null)
            {
                return nested;
            }
        }

        return null;
    }

    private void OnWindowClosed(object? sender, EventArgs e)
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;

        _viewModel.PropertyChanged -= OnViewModelPropertyChanged;
        SizeChanged -= OnWindowSizeChanged;
        Loaded -= OnWindowLoaded;
        Closed -= OnWindowClosed;

        _hotkeys?.Dispose();
        _hotkeys = null;
        _viewModel.Dispose();
    }
}
