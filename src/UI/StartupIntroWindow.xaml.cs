using System;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Threading;

namespace AuraBar.UI;

/// <summary>
/// One-shot launch animation: Neo fades in at the centre of the screen, waves a little vector
/// hand with a greeting bubble, then springs up into the notch before the bar appears.
/// </summary>
public partial class StartupIntroWindow : Window
{
    private readonly DispatcherTimer _leapTimer = new(DispatcherPriority.Normal);
    private readonly DispatcherTimer _finishTimer = new(DispatcherPriority.Normal);
    private bool _finished;

    public StartupIntroWindow()
    {
        InitializeComponent();

        Loaded += OnLoaded;
        Closed += OnClosed;
    }

    /// <summary>Raised once the greeting has landed (or the user skipped it).</summary>
    public event EventHandler? Finished;

    private void OnLoaded(object sender, RoutedEventArgs e)
    {
        var back = new BackEase { Amplitude = 0.28, EasingMode = EasingMode.EaseOut };

        NeoHost.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(240))
        {
            EasingFunction = new SineEase { EasingMode = EasingMode.EaseOut }
        });

        NeoScale.BeginAnimation(ScaleTransform.ScaleXProperty,
            new DoubleAnimation(0.72, 1, TimeSpan.FromMilliseconds(460)) { EasingFunction = back });
        NeoScale.BeginAnimation(ScaleTransform.ScaleYProperty,
            new DoubleAnimation(0.72, 1, TimeSpan.FromMilliseconds(460)) { EasingFunction = back });

        // Friendly wave: three quick swings of the hand.
        var wave = new DoubleAnimation(-24, 26, TimeSpan.FromMilliseconds(210))
        {
            AutoReverse = true,
            RepeatBehavior = new RepeatBehavior(3),
            BeginTime = TimeSpan.FromMilliseconds(320),
            EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut }
        };
        HandWave.BeginAnimation(RotateTransform.AngleProperty, wave);

        Bubble.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(300))
        {
            BeginTime = TimeSpan.FromMilliseconds(260),
            EasingFunction = new SineEase { EasingMode = EasingMode.EaseOut }
        });

        Brand.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 0.85, TimeSpan.FromMilliseconds(360))
        {
            BeginTime = TimeSpan.FromMilliseconds(420)
        });

        var swap = new DispatcherTimer(DispatcherPriority.Normal, Dispatcher)
        {
            Interval = TimeSpan.FromMilliseconds(1350)
        };
        swap.Tick += (_, _) =>
        {
            swap.Stop();
            GreetText.Text = "Welcome back.";
            GreetSub.Text = "Everything is ready at the top of your screen.";
        };
        swap.Start();

        _leapTimer.Interval = TimeSpan.FromMilliseconds(2650);
        _leapTimer.Tick += OnLeap;
        _leapTimer.Start();
    }

    private void OnLeap(object? sender, EventArgs e)
    {
        _leapTimer.Stop();

        var workArea = SystemParameters.WorkArea;
        var targetY = (workArea.Top + 26) - (ActualHeight / 2);
        var spring = new BackEase { Amplitude = 0.32, EasingMode = EasingMode.EaseOut };

        // Crouch, then spring up into the notch.
        var arc = new DoubleAnimationUsingKeyFrames();
        arc.KeyFrames.Add(new EasingDoubleKeyFrame(0, KeyTime.FromTimeSpan(TimeSpan.Zero)));
        arc.KeyFrames.Add(new EasingDoubleKeyFrame(34, KeyTime.FromTimeSpan(TimeSpan.FromMilliseconds(110)),
            new QuadraticEase { EasingMode = EasingMode.EaseIn }));
        arc.KeyFrames.Add(new EasingDoubleKeyFrame(targetY, KeyTime.FromTimeSpan(TimeSpan.FromMilliseconds(900)),
            spring));

        NeoMove.BeginAnimation(TranslateTransform.YProperty, arc);

        NeoScale.BeginAnimation(ScaleTransform.ScaleXProperty,
            new DoubleAnimation(1, 0.3, TimeSpan.FromMilliseconds(880))
            {
                BeginTime = TimeSpan.FromMilliseconds(90),
                EasingFunction = new SineEase { EasingMode = EasingMode.EaseIn }
            });
        NeoScale.BeginAnimation(ScaleTransform.ScaleYProperty,
            new DoubleAnimation(1, 0.3, TimeSpan.FromMilliseconds(880))
            {
                BeginTime = TimeSpan.FromMilliseconds(90),
                EasingFunction = new SineEase { EasingMode = EasingMode.EaseIn }
            });

        Bubble.BeginAnimation(OpacityProperty,
            new DoubleAnimation(0, TimeSpan.FromMilliseconds(220)));
        Brand.BeginAnimation(OpacityProperty,
            new DoubleAnimation(0, TimeSpan.FromMilliseconds(300)));

        NeoHost.BeginAnimation(OpacityProperty, new DoubleAnimation(1, 0, TimeSpan.FromMilliseconds(260))
        {
            BeginTime = TimeSpan.FromMilliseconds(760)
        });

        _finishTimer.Interval = TimeSpan.FromMilliseconds(1080);
        _finishTimer.Tick += (_, _) => Finish();
        _finishTimer.Start();
    }

    private void Finish()
    {
        if (_finished)
        {
            return;
        }

        _finished = true;

        _finishTimer.Stop();
        _leapTimer.Stop();

        Finished?.Invoke(this, EventArgs.Empty);
        Close();
    }

    private void OnSkip(object sender, System.Windows.Input.MouseButtonEventArgs e) => Finish();

    private void OnClosed(object? sender, EventArgs e)
    {
        _leapTimer.Stop();
        _finishTimer.Stop();

        if (!_finished)
        {
            Finish();
        }
    }
}
