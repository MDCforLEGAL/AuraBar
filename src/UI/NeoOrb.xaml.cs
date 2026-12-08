using System;
using System.Windows.Controls;
using System.Windows.Media.Animation;

namespace AuraBar.UI;

/// <summary>The shared vector Neo orb used by the intro and the detached chat window.</summary>
public partial class NeoOrb : UserControl
{
    public NeoOrb()
    {
        InitializeComponent();
    }

    /// <summary>Plays a quick eye blink by squashing the eye stack vertically.</summary>
    public void Blink()
    {
        var animation = new DoubleAnimation(1, 0.08, TimeSpan.FromMilliseconds(90))
        {
            AutoReverse = true,
            EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut }
        };

        EyeScale.BeginAnimation(System.Windows.Media.ScaleTransform.ScaleYProperty, animation);
    }
}
