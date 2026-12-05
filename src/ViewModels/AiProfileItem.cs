using System;
using System.Windows.Input;
using AuraBar.Models;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace AuraBar.ViewModels;

/// <summary>
/// Editable, observable view of one <see cref="AiProfile"/>. Field edits are written straight
/// into the model and reported to the owning view model, which persists the config.
/// </summary>
public sealed class AiProfileItem : ObservableObject
{
    private readonly Action<AiProfileItem> _changed;

    public AiProfileItem(
        AiProfile profile,
        Action<AiProfileItem> changed,
        Action<AiProfileItem> activate,
        Action<AiProfileItem> remove)
    {
        Profile = profile;
        _changed = changed;

        ActivateCommand = new RelayCommand(() => activate(this));
        RemoveCommand = new RelayCommand(() => remove(this));
    }

    public AiProfile Profile { get; }

    public ICommand ActivateCommand { get; }

    public ICommand RemoveCommand { get; }

    public string Id => Profile.Id;

    public string Name
    {
        get => Profile.Name;
        set
        {
            if (string.Equals(Profile.Name, value, StringComparison.Ordinal))
            {
                return;
            }

            Profile.Name = value;
            OnPropertyChanged();
            OnPropertyChanged(nameof(DisplayText));
            _changed(this);
        }
    }

    public string BaseUrl
    {
        get => Profile.BaseUrl;
        set
        {
            if (string.Equals(Profile.BaseUrl, value, StringComparison.Ordinal))
            {
                return;
            }

            Profile.BaseUrl = value;
            OnPropertyChanged();
            _changed(this);
        }
    }

    public string ApiKey
    {
        get => Profile.ApiKey;
        set
        {
            if (string.Equals(Profile.ApiKey, value, StringComparison.Ordinal))
            {
                return;
            }

            Profile.ApiKey = value;
            OnPropertyChanged();
            OnPropertyChanged(nameof(IsConfigured));
            OnPropertyChanged(nameof(KeyStatusText));
            _changed(this);
        }
    }

    public string ModelName
    {
        get => Profile.Model;
        set
        {
            if (string.Equals(Profile.Model, value, StringComparison.Ordinal))
            {
                return;
            }

            Profile.Model = value;
            OnPropertyChanged();
            OnPropertyChanged(nameof(DisplayText));
            _changed(this);
        }
    }

    public AiProfileKind Kind
    {
        get => Profile.Kind;
        set
        {
            if (Profile.Kind == value)
            {
                return;
            }

            Profile.Kind = value;
            OnPropertyChanged();
            OnPropertyChanged(nameof(KindText));
            _changed(this);
        }
    }

    public bool IsConfigured => !string.IsNullOrWhiteSpace(Profile.ApiKey);

    public string KindText => Profile.Kind == AiProfileKind.Anthropic ? "Anthropic" : "OpenAI-compatible";

    public string KeyStatusText => IsConfigured ? "key saved" : "no key";

    public string DisplayText => Name + " · " + ModelName;

    public string BadgeText => Name.Length <= 12 ? Name : Name[..12];

    private bool _isActive;

    public bool IsActive
    {
        get => _isActive;
        set
        {
            if (_isActive == value)
            {
                return;
            }

            _isActive = value;
            OnPropertyChanged();
        }
    }
}
