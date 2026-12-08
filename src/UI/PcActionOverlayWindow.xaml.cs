using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Threading;
using AuraBar.Services;

namespace AuraBar.UI;

/// <summary>
/// Full-screen click-through overlay that performs Neo's PC-command animation: either a glowing
/// Neo-cursor gliding to a real desktop icon with a click ripple, or a hop with a tiny glowing
/// laptop typing out the launch before it closes again.
/// </summary>
public partial class PcActionOverlayWindow : Window
{
    private readonly PcCommandPlan _plan;
    private readonly DispatcherTimer _closeTimer = new(DispatcherPriority.Normal);
    private readonly DispatcherTimer _typingTimer = new(DispatcherPriority.Normal);
    private bool _started;

    public PcActionOverlayWindow(PcCommandPlan plan)
    {
        _plan = plan;

        InitializeComponent();

        Loaded += OnLoaded;
        Closed += (_, _) =>
        {
            _closeTimer.Stop();
            _typingTimer.Stop();
        };
    }

    private void OnLoaded(object sender, RoutedEventArgs e)
    {
        if (_started)
        {
            return;
        }

        _started = true;

        var width = ActualWidth > 0 ? ActualWidth : SystemParameters.PrimaryScreenWidth;
        var height = ActualHeight > 0 ? ActualHeight : SystemParameters.PrimaryScreenHeight;

        var startX = width / 2 - 23;
        var startY = -18.0;

        Canvas.SetLeft(CursorGroup, startX);
        Canvas.SetTop(CursorGroup, startY);

        ActionText.Text = _plan.Label;
        ActionLabel.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
        Canvas.SetLeft(ActionLabel, Math.Max(16, width / 2 - ActionLabel.DesiredSize.Width / 2));
        Canvas.SetTop(ActionLabel, 22);

        CursorGroup.BeginAnimation(OpacityProperty,
            new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(180)));

        ActionLabel.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(220))
        {
            BeginTime = TimeSpan.FromMilliseconds(140)
        });

        if (_plan.FoundOnDesktop)
        {
            AnimateDesktopClick(startX, startY, width, height);
        }
        else
        {
            AnimateLaptopLaunch(startX, startY, width, height);
        }
    }

    private void AnimateDesktopClick(double startX, double startY, double width, double height)
    {
        var targetX = Math.Clamp(_plan.IconX - 23, 24, width - 48);
        var targetY = Math.Clamp(_plan.IconY - 23, 24, height - 48);

        var glide = new DoubleAnimationUsingKeyFrames();
        glide.KeyFrames.Add(new EasingDoubleKeyFrame(0, KeyTime.FromTimeSpan(TimeSpan.Zero)));
        glide.KeyFrames.Add(new EasingDoubleKeyFrame((targetX - startX) * 0.55,
            KeyTime.FromTimeSpan(TimeSpan.FromMilliseconds(330)),
            new SineEase { EasingMode = EasingMode.EaseInOut }));
        glide.KeyFrames.Add(new EasingDoubleKeyFrame(targetX - startX,
            KeyTime.FromTimeSpan(TimeSpan.FromMilliseconds(680)),
            new SineEase { EasingMode = EasingMode.EaseOut }));

        var glideY = new DoubleAnimationUsingKeyFrames();
        glideY.KeyFrames.Add(new EasingDoubleKeyFrame(0, KeyTime.FromTimeSpan(TimeSpan.Zero)));
        glideY.KeyFrames.Add(new EasingDoubleKeyFrame((targetY - startY) * 0.5,
            KeyTime.FromTimeSpan(TimeSpan.FromMilliseconds(300)),
            new QuadraticEase { EasingMode = EasingMode.EaseInOut }));
        glideY.KeyFrames.Add(new EasingDoubleKeyFrame(targetY - startY,
            KeyTime.FromTimeSpan(TimeSpan.FromMilliseconds(680)),
            new BackEase { Amplitude = 0.18, EasingMode = EasingMode.EaseOut }));

        CursorMove.BeginAnimation(TranslateTransform.XProperty, glide);
        CursorMove.BeginAnimation(TranslateTransform.YProperty, glideY);

        // Ripple where the click lands.
        Canvas.SetLeft(ClickRipple, targetX + 18);
        Canvas.SetTop(ClickRipple, targetY + 18);

        var ripple = new DoubleAnimation(1, 7, TimeSpan.FromMilliseconds(520))
        {
            BeginTime = TimeSpan.FromMilliseconds(660),
            EasingFunction = new SineEase { EasingMode = EasingMode.EaseOut }
        };
        var rippleFade = new DoubleAnimation(0.9, 0, TimeSpan.FromMilliseconds(520))
        {
            BeginTime = TimeSpan.FromMilliseconds(660)
        };

        ClickRipple.RenderTransformOrigin = new Point(0.5, 0.5);
        ClickRipple.RenderTransform = new ScaleTransform(1, 1);
        var scale = (ScaleTransform)ClickRipple.RenderTransform;
        scale.BeginAnimation(ScaleTransform.ScaleXProperty, ripple);
        scale.BeginAnimation(ScaleTransform.ScaleYProperty, ripple);
        ClickRipple.BeginAnimation(OpacityProperty, rippleFade);

        // Zip back into the notch once the click has landed.
        CursorMove.BeginAnimation(TranslateTransform.XProperty,
            new DoubleAnimation(targetX - startX, 0, TimeSpan.FromMilliseconds(420))
            {
                BeginTime = TimeSpan.FromMilliseconds(760),
                EasingFunction = new QuadraticEase { EasingMode = EasingMode.EaseIn }
            });
        CursorMove.BeginAnimation(TranslateTransform.YProperty,
            new DoubleAnimation(targetY - startY, 0, TimeSpan.FromMilliseconds(420))
            {
                BeginTime = TimeSpan.FromMilliseconds(760),
                EasingFunction = new QuadraticEase { EasingMode = EasingMode.EaseIn }
            });

        CursorGroup.BeginAnimation(OpacityProperty, new DoubleAnimation(1, 0, TimeSpan.FromMilliseconds(220))
        {
            BeginTime = TimeSpan.FromMilliseconds(1060)
        });

        ActionLabel.BeginAnimation(OpacityProperty, new DoubleAnimation(1, 0, TimeSpan.FromMilliseconds(260))
        {
            BeginTime = TimeSpan.FromMilliseconds(1150)
        });

        ScheduleClose(1650);
    }

    private void AnimateLaptopLaunch(double startX, double startY, double width, double height)
    {
        var centerX = width / 2;
        var centerY = height / 2;

        var hop = new DoubleAnimation(0, centerY - startY - 26, TimeSpan.FromMilliseconds(460))
        {
            EasingFunction = new BackEase { Amplitude = 0.3, EasingMode = EasingMode.EaseOut }
        };
        var hopX = new DoubleAnimation(0, centerX - startX - 23, TimeSpan.FromMilliseconds(460))
        {
            EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut }
        };

        CursorMove.BeginAnimation(TranslateTransform.XProperty, hopX);
        CursorMove.BeginAnimation(TranslateTransform.YProperty, hop);

        Canvas.SetLeft(Laptop, centerX - 110);
        Canvas.SetTop(Laptop, centerY - 30);

        Laptop.RenderTransformOrigin = new Point(0.5, 0.5);
        var scale = new ScaleTransform(0.7, 0.7);
        Laptop.RenderTransform = scale;

        scale.BeginAnimation(ScaleTransform.ScaleXProperty,
            new DoubleAnimation(0.7, 1, TimeSpan.FromMilliseconds(320))
            {
                BeginTime = TimeSpan.FromMilliseconds(340),
                EasingFunction = new BackEase { Amplitude = 0.3, EasingMode = EasingMode.EaseOut }
            });
        scale.BeginAnimation(ScaleTransform.ScaleYProperty,
            new DoubleAnimation(0.7, 1, TimeSpan.FromMilliseconds(320))
            {
                BeginTime = TimeSpan.FromMilliseconds(340),
                EasingFunction = new BackEase { Amplitude = 0.3, EasingMode = EasingMode.EaseOut }
            });

        Laptop.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(240))
        {
            BeginTime = TimeSpan.FromMilliseconds(300)
        });

        CursorGroup.BeginAnimation(OpacityProperty, new DoubleAnimation(1, 0, TimeSpan.FromMilliseconds(200))
        {
            BeginTime = TimeSpan.FromMilliseconds(320)
        });

        TerminalLine.Text = "> " + (_plan.Argument.Length > 0 ? _plan.Argument : _plan.Label);

        var frames = new[] { "> _  ▮", "> _ ▌  ▮", "> launching  ▮", "> _" };
        var index = 0;

        _typingTimer.Interval = TimeSpan.FromMilliseconds(180);
        _typingTimer.Tick += (_, _) =>
        {
            TerminalGlyphs.Text = frames[index % frames.Length];
            index++;
        };
        _typingTimer.Start();

        ActionLabel.BeginAnimation(OpacityProperty, new DoubleAnimation(1, 0, TimeSpan.FromMilliseconds(240))
        {
            BeginTime = TimeSpan.FromMilliseconds(1250)
        });

        Laptop.BeginAnimation(OpacityProperty, new DoubleAnimation(1, 0, TimeSpan.FromMilliseconds(280))
        {
            BeginTime = TimeSpan.FromMilliseconds(1500)
        });

        ScheduleClose(1900);
    }

    private void ScheduleClose(int milliseconds)
    {
        _closeTimer.Interval = TimeSpan.FromMilliseconds(milliseconds);
        _closeTimer.Tick += (_, _) =>
        {
            _closeTimer.Stop();
            _typingTimer.Stop();
            Close();
        };
        _closeTimer.Start();
    }
}
