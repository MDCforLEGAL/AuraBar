using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using AuraBar.Models;

namespace AuraBar.UI.Views;

public partial class FileShelfView : UserControl
{
    private Point _dragStart;
    private ShelfFile? _dragCandidate;

    public FileShelfView()
    {
        InitializeComponent();
    }

    private void OnFileMouseDown(object sender, MouseButtonEventArgs e)
    {
        _dragStart = e.GetPosition(null);
        _dragCandidate = (sender as FrameworkElement)?.DataContext as ShelfFile;
    }

    private void OnFileMouseMove(object sender, MouseEventArgs e)
    {
        if (e.LeftButton != MouseButtonState.Pressed || _dragCandidate is null)
        {
            return;
        }

        var delta = e.GetPosition(null) - _dragStart;

        if (Math.Abs(delta.X) < SystemParameters.MinimumHorizontalDragDistance &&
            Math.Abs(delta.Y) < SystemParameters.MinimumVerticalDragDistance)
        {
            return;
        }

        var file = _dragCandidate;
        _dragCandidate = null;

        try
        {
            var data = new DataObject(DataFormats.FileDrop, new[] { file.Path });
            DragDrop.DoDragDrop((DependencyObject)sender, data, DragDropEffects.Copy | DragDropEffects.Move);
        }
        catch (Exception)
        {
            // A shell that refuses the drop simply cancels it.
        }
    }
}
