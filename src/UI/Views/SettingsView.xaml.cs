using System;
using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using AuraBar.ViewModels;

namespace AuraBar.UI.Views;

public partial class SettingsView : UserControl
{
    private MainViewModel? _viewModel;
    private bool _syncing;

    public SettingsView()
    {
        InitializeComponent();

        DataContextChanged += OnDataContextChanged;
        Loaded += (_, _) => Attach();
        Unloaded += (_, _) => Detach();

        ApiKeyBox.DataContextChanged += (_, _) => SyncPassword();
    }

    private void OnDataContextChanged(object? sender, DependencyPropertyChangedEventArgs e)
    {
        Detach();
        Attach();
    }

    private void Attach()
    {
        if (_viewModel is not null || DataContext is not MainViewModel viewModel)
        {
            return;
        }

        _viewModel = viewModel;
        _viewModel.PropertyChanged += OnViewModelPropertyChanged;
        SyncPassword();
    }

    private void Detach()
    {
        if (_viewModel is null)
        {
            return;
        }

        _viewModel.PropertyChanged -= OnViewModelPropertyChanged;
        _viewModel = null;
    }

    private void OnViewModelPropertyChanged(object? sender, PropertyChangedEventArgs e)
    {
        if (e.PropertyName == nameof(MainViewModel.SelectedProfile))
        {
            Dispatcher.BeginInvoke(new Action(SyncPassword));
        }
    }

    private void SyncPassword()
    {
        if (ApiKeyBox is null)
        {
            return;
        }

        _syncing = true;
        ApiKeyBox.Password = (ApiKeyBox.DataContext as AiProfileItem)?.ApiKey ?? string.Empty;
        _syncing = false;
    }

    private void OnApiKeyChanged(object sender, RoutedEventArgs e)
    {
        if (_syncing || ApiKeyBox.DataContext is not AiProfileItem profile)
        {
            return;
        }

        profile.ApiKey = ApiKeyBox.Password;
    }
}
