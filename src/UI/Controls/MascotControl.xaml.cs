using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Threading;
using AuraBar.Core;
using AuraBar.Models;

namespace AuraBar.UI.Controls;

/// <summary>Expressions the mascot can wear.</summary>
public enum MascotExpression
{
    Idle,
    Streaming,
    Listening,
    Dragging,
    Happy
}

/// <summary>
/// "Coucou", the vector companion living in the notch. It breathes, blinks, follows the
/// cursor with its pupils, squints when petted and reflects what AuraBar is doing.
/// </summary>
public partial class MascotControl : UserControl
{
    public static readonly DependencyProperty ExpressionProperty = DependencyProperty.Register(
        nameof(Expression),
        typeof(MascotExpression),
        typeof(MascotControl),
        new PropertyMetadata(MascotExpression.Idle, OnExpressionChanged));

    public static readonly DependencyProperty AccentBrushProperty = DependencyProperty.Register(
        nameof(AccentBrush),
        typeof(Brush),
        typeof(MascotControl),
        new PropertyMetadata(Brushes.Cyan));

    public static readonly DependencyProperty PersonalityProperty = DependencyProperty.Register(
        nameof(Personality),
        typeof(string),
        typeof(MascotControl),
        new PropertyMetadata(MascotPersonalities.Playful));

    private readonly DispatcherTimer _blinkTimer;
    private readonly DispatcherTimer _cursorTimer;
    private readonly DispatcherTimer _happyTimer;
    private readonly Random _random = new();

    private DateTime _happyUntil = DateTime.MinValue;
    private double _pupilX;
    private double _pupilY;
    private bool _loaded;
    private MascotExpression _lastExpression = MascotExpression.Idle;

    public MascotControl()
    {
        InitializeComponent();

        _blinkTimer = new DispatcherTimer(DispatcherPriority.Background);
        _blinkTimer.Tick += OnBlinkTick;

        _cursorTimer = new DispatcherTimer(DispatcherPriority.Background)
        {
            Interval = TimeSpan.FromMilliseconds(40)
        };
        _cursorTimer.Tick += OnCursorTick;

        _happyTimer = new DispatcherTimer(DispatcherPriority.Normal)
        {
            Interval = TimeSpan.FromMilliseconds(1500)
        };
        _happyTimer.Tick += OnHappyTimerTick;

        Loaded += OnLoaded;
        Unloaded += OnUnloaded;
    }

    /// <summary>Raised when the user clicks the mascot.</summary>
    public event EventHandler? Petted;

    public MascotExpression Expression
    {
        get => (MascotExpression)GetValue(ExpressionProperty);
        set => SetValue(ExpressionProperty, value);
    }

    public Brush AccentBrush
    {
        get => (Brush)GetValue(AccentBrushProperty);
        set => SetValue(AccentBrushProperty, value);
    }

    public string Personality
    {
        get => (string)GetValue(PersonalityProperty);
        set => SetValue(PersonalityProperty, value);
    }

    private MascotExpression EffectiveExpression =>
        DateTime.Now < _happyUntil ? MascotExpression.Happy : Expression;

    private static void OnExpressionChanged(DependencyObject d, DependencyPropertyChangedEventArgs e)
    {
        if (d is MascotControl mascot && mascot._loaded)
        {
            mascot.ApplyExpression();
        }
    }

    private void OnLoaded(object sender, RoutedEventArgs e)
    {
        _loaded = true;
        StartBreathing();
        ScheduleBlink();
        _cursorTimer.Start();
        ApplyExpression();
    }

    private void OnUnloaded(object sender, RoutedEventArgs e)
    {
        _loaded = false;
        _blinkTimer.Stop();
        _cursorTimer.Stop();
        _happyTimer.Stop();
    }

    private void OnMascotMouseDown(object sender, MouseButtonEventArgs e)
    {
        e.Handled = true;
        Pet();
        Petted?.Invoke(this, EventArgs.Empty);
    }

    /// <summary>Plays the happy squint and bounce without a mouse event.</summary>
    public void Pet()
    {
        _happyUntil = DateTime.Now.AddMilliseconds(1400);
        ApplyExpression();
        Bounce();

        _happyTimer.Stop();
        _happyTimer.Start();
    }

    private void OnHappyTimerTick(object? sender, EventArgs e)
    {
        _happyTimer.Stop();
        ApplyExpression();
    }

    private void ApplyExpression()
    {
        var expression = EffectiveExpression;
        var happy = expression == MascotExpression.Happy;
        var streaming = expression == MascotExpression.Streaming;
        var listening = expression == MascotExpression.Listening;
        var dragging = expression == MascotExpression.Dragging;

        NormalEyes.Visibility = happy || streaming ? Visibility.Collapsed : Visibility.Visible;
        HappyEyes.Visibility = happy ? Visibility.Visible : Visibility.Collapsed;
        StreamingEyes.Visibility = streaming ? Visibility.Visible : Visibility.Collapsed;
        MusicBars.Visibility = listening ? Visibility.Visible : Visibility.Collapsed;

        if (streaming)
        {
            StartRings();
        }
        else
        {
            StopRings();
        }

        if (listening)
        {
            StartBars();
        }
        else
        {
            StopBars();
        }

        var pupilScale = dragging ? 1.45 : 1.0;
        LeftPupilScale.ScaleX = pupilScale;
        LeftPupilScale.ScaleY = pupilScale;
        RightPupilScale.ScaleX = pupilScale;
        RightPupilScale.ScaleY = pupilScale;

        Halo.Opacity = dragging ? 0.30 : streaming ? 0.24 : happy ? 0.20 : 0.13;

        if (dragging && _lastExpression != MascotExpression.Dragging)
        {
            Bounce();
        }

        _lastExpression = expression;
    }

    private void StartBreathing()
    {
        var breathe = new DoubleAnimation(-1.3, TimeSpan.FromMilliseconds(2400))
        {
            AutoReverse = true,
            RepeatBehavior = RepeatBehavior.Forever,
            EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut }
        };

        BodyFloat.BeginAnimation(TranslateTransform.YProperty, breathe);
    }

    private void Bounce()
    {
        var bounce = new DoubleAnimationUsingKeyFrames
        {
            Duration = TimeSpan.FromMilliseconds(520),
            FillBehavior = FillBehavior.Stop
        };

        bounce.KeyFrames.Add(new EasingDoubleKeyFrame(0, KeyTime.FromPercent(0)));
        bounce.KeyFrames.Add(new EasingDoubleKeyFrame(-5, KeyTime.FromPercent(0.35),
            new QuadraticEase { EasingMode = EasingMode.EaseOut }));
        bounce.KeyFrames.Add(new EasingDoubleKeyFrame(0, KeyTime.FromPercent(1),
            new BounceEase { Bounces = 2, Bounciness = 2, EasingMode = EasingMode.EaseOut }));

        bounce.Completed += (_, _) => StartBreathing();
        BodyFloat.BeginAnimation(TranslateTransform.YProperty, bounce, HandoffBehavior.SnapshotAndReplace);
    }

    private void ScheduleBlink()
    {
        _blinkTimer.Stop();
        _blinkTimer.Interval = TimeSpan.FromMilliseconds(_random.Next(2300, 5600));
        _blinkTimer.Start();
    }

    private void OnBlinkTick(object? sender, EventArgs e)
    {
        _blinkTimer.Stop();

        if (_loaded && NormalEyes.Visibility == Visibility.Visible && IsVisible)
        {
            Blink();
        }

        ScheduleBlink();
    }

    private void Blink()
    {
        var blink = new DoubleAnimationUsingKeyFrames
        {
            Duration = TimeSpan.FromMilliseconds(180)
        };

        blink.KeyFrames.Add(new DiscreteDoubleKeyFrame(1, KeyTime.FromPercent(0)));
        blink.KeyFrames.Add(new EasingDoubleKeyFrame(0.08, KeyTime.FromPercent(0.45),
            new SineEase { EasingMode = EasingMode.EaseIn }));
        blink.KeyFrames.Add(new EasingDoubleKeyFrame(1, KeyTime.FromPercent(1),
            new SineEase { EasingMode = EasingMode.EaseOut }));

        LeftEyeScale.BeginAnimation(ScaleTransform.ScaleYProperty, blink);
        RightEyeScale.BeginAnimation(ScaleTransform.ScaleYProperty, blink);
    }

    private void OnCursorTick(object? sender, EventArgs e)
    {
        if (!_loaded || !IsVisible || NormalEyes.Visibility != Visibility.Visible)
        {
            return;
        }

        if (!NativeMethods.GetCursorPos(out var screen))
        {
            return;
        }

        Point local;
        try
        {
            local = PointFromScreen(new Point(screen.X, screen.Y));
        }
        catch (InvalidOperationException)
        {
            return;
        }

        var targetX = Math.Clamp((local.X - (ActualWidth / 2)) / 90.0, -1, 1) * 1.7;
        var targetY = Math.Clamp((local.Y - (ActualHeight / 2)) / 90.0, -1, 1) * 1.3;

        _pupilX += (targetX - _pupilX) * 0.25;
        _pupilY += (targetY - _pupilY) * 0.25;

        LeftPupilOffset.X = _pupilX;
        LeftPupilOffset.Y = _pupilY;
        RightPupilOffset.X = _pupilX;
        RightPupilOffset.Y = _pupilY;
    }

    private void StartRings()
    {
        LeftRingRotate.BeginAnimation(
            RotateTransform.AngleProperty,
            new DoubleAnimation(0, 360, TimeSpan.FromMilliseconds(1600))
            {
                RepeatBehavior = RepeatBehavior.Forever
            });

        RightRingRotate.BeginAnimation(
            RotateTransform.AngleProperty,
            new DoubleAnimation(360, 0, TimeSpan.FromMilliseconds(2200))
            {
                RepeatBehavior = RepeatBehavior.Forever
            });

        StreamingEyes.BeginAnimation(
            OpacityProperty,
            new DoubleAnimation(0.55, 1, TimeSpan.FromMilliseconds(720))
            {
                AutoReverse = true,
                RepeatBehavior = RepeatBehavior.Forever,
                EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut }
            });
    }

    private void StopRings()
    {
        LeftRingRotate.BeginAnimation(RotateTransform.AngleProperty, null);
        RightRingRotate.BeginAnimation(RotateTransform.AngleProperty, null);
        StreamingEyes.BeginAnimation(OpacityProperty, null);
        StreamingEyes.Opacity = 1;
    }

    private void StartBars()
    {
        AnimateBar(Bar1Scale, 0.35, 1.0, 380);
        AnimateBar(Bar2Scale, 0.45, 1.15, 300);
        AnimateBar(Bar3Scale, 0.3, 0.95, 460);
    }

    private void StopBars()
    {
        Bar1Scale.BeginAnimation(ScaleTransform.ScaleYProperty, null);
        Bar2Scale.BeginAnimation(ScaleTransform.ScaleYProperty, null);
        Bar3Scale.BeginAnimation(ScaleTransform.ScaleYProperty, null);
        Bar1Scale.ScaleY = 1;
        Bar2Scale.ScaleY = 1;
        Bar3Scale.ScaleY = 1;
    }

    private static void AnimateBar(ScaleTransform scale, double from, double to, int milliseconds)
    {
        scale.BeginAnimation(
            ScaleTransform.ScaleYProperty,
            new DoubleAnimation(from, to, TimeSpan.FromMilliseconds(milliseconds))
            {
                AutoReverse = true,
                RepeatBehavior = RepeatBehavior.Forever,
                EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut }
            });
    }
}
