using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
using AuraBar.Models;
using AuraBar.Services;
using AuraBar.ViewModels;

namespace AuraBar.UI;

/// <summary>One rendered chat bubble in the detached window.</summary>
public sealed class ChatBubble : INotifyPropertyChanged
{
    private static readonly SolidColorBrush UserBackground = Frozen(Color.FromRgb(0x0B, 0x14, 0x24));
    private static readonly SolidColorBrush UserBorder = Frozen(Color.FromRgb(0x1C, 0x39, 0x66));
    private static readonly SolidColorBrush AiBackground = Frozen(Color.FromRgb(0x08, 0x08, 0x0A));
    private static readonly SolidColorBrush AiBorder = Frozen(Color.FromRgb(0x18, 0x18, 0x1B));
    private static readonly SolidColorBrush UserLabel = Frozen(Color.FromRgb(0x7C, 0xC4, 0xFF));
    private static readonly SolidColorBrush AiLabel = Frozen(Color.FromRgb(0x8A, 0x93, 0xA3));

    private string _text = string.Empty;
    private string _typing = string.Empty;

    public ChatBubble(string role, string text)
    {
        IsUser = string.Equals(role, "user", StringComparison.OrdinalIgnoreCase);
        _text = text;
    }

    public bool IsUser { get; }

    public string Label => IsUser ? "YOU" : "NEO";

    public HorizontalAlignment Alignment => IsUser ? HorizontalAlignment.Right : HorizontalAlignment.Left;

    public Brush Background => IsUser ? UserBackground : AiBackground;

    public Brush BorderBrush => IsUser ? UserBorder : AiBorder;

    public Brush LabelBrush => IsUser ? UserLabel : AiLabel;

    public Thickness Margin => IsUser ? new Thickness(48, 4, 0, 4) : new Thickness(0, 4, 48, 4);

    public string Text
    {
        get => _text;
        set
        {
            if (_text == value)
            {
                return;
            }

            _text = value;
            OnPropertyChanged();
        }
    }

    public string Typing
    {
        get => _typing;
        set
        {
            if (_typing == value)
            {
                return;
            }

            _typing = value;
            OnPropertyChanged();
        }
    }

    public event PropertyChangedEventHandler? PropertyChanged;

    private void OnPropertyChanged([CallerMemberName] string? name = null) =>
        PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(name));

    private static SolidColorBrush Frozen(Color color)
    {
        var brush = new SolidColorBrush(color);
        brush.Freeze();
        return brush;
    }
}

/// <summary>
/// Standalone OLED chat window with a Neo companion, multi-turn context and the shared chat
/// history, so a conversation can continue while the notch stays out of the way.
/// </summary>
public partial class AiChatWindow : Window
{
    private readonly MainViewModel _viewModel;
    private readonly ChatHistoryService _chatHistory;
    private readonly DispatcherTimer _blinkTimer;

    private readonly List<AiMessage> _history = new();
    private string? _sessionId;
    private bool _busy;
    private ChatBubble? _liveBubble;

    public AiChatWindow(MainViewModel viewModel, ChatHistoryService chatHistory)
    {
        _viewModel = viewModel;
        _chatHistory = chatHistory;

        InitializeComponent();

        MessagesList.ItemsSource = Messages;
        SessionsList.ItemsSource = _chatHistory.Sessions;

        _blinkTimer = new DispatcherTimer(DispatcherPriority.Background)
        {
            Interval = TimeSpan.FromSeconds(3.2)
        };
        _blinkTimer.Tick += (_, _) => HeaderNeo.Blink();
        _blinkTimer.Start();

        _viewModel.PropertyChanged += OnViewModelPropertyChanged;
        Loaded += (_, _) => Input.Focus();
        Closed += (_, _) =>
        {
            _blinkTimer.Stop();
            _viewModel.PropertyChanged -= OnViewModelPropertyChanged;
        };

        RefreshChrome();
    }

    public ObservableCollection<ChatBubble> Messages { get; } = new();

    private void RefreshChrome()
    {
        ProviderLine.Text = _viewModel.ActiveProviderName + " · " + _viewModel.AppVersionText;
        StatusLine.Text = _viewModel.IsStreaming ? "Neo is thinking…" : _viewModel.StatusMessage;
    }

    private void OnViewModelPropertyChanged(object? sender, PropertyChangedEventArgs e)
    {
        if (e.PropertyName is nameof(MainViewModel.Response) && _liveBubble is not null)
        {
            var text = _viewModel.Response;

            if (!string.IsNullOrWhiteSpace(text))
            {
                _liveBubble.Text = text;
                _liveBubble.Typing = string.Empty;
                ScrollToEnd();
            }
        }

        if (e.PropertyName is nameof(MainViewModel.IsStreaming) or nameof(MainViewModel.StatusMessage) or
            nameof(MainViewModel.ActiveProviderName))
        {
            RefreshChrome();
        }
    }

    private async void OnSend(object sender, RoutedEventArgs e) => await SendAsync();

    private async void OnInputKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter && !Keyboard.Modifiers.HasFlag(ModifierKeys.Shift))
        {
            e.Handled = true;
            await SendAsync();
        }
    }

    private async Task SendAsync()
    {
        if (_busy)
        {
            return;
        }

        var prompt = Input.Text.Trim();

        if (prompt.Length == 0)
        {
            return;
        }

        Input.Clear();

        _busy = true;
        RefreshChrome();

        Messages.Add(new ChatBubble("user", prompt));
        _history.Add(AiMessage.User(prompt));

        _liveBubble = new ChatBubble("assistant", string.Empty) { Typing = "typing…" };
        Messages.Add(_liveBubble);
        ScrollToEnd();

        try
        {
            await _viewModel.AskInConversationAsync(prompt, _history);

            var answer = string.IsNullOrWhiteSpace(_viewModel.Response)
                ? "No response — check the active endpoint and API key."
                : _viewModel.Response.Trim();

            _liveBubble.Text = answer;
            _liveBubble.Typing = string.Empty;
            _history.Add(AiMessage.Assistant(answer));

            SaveChat();
        }
        catch (Exception ex)
        {
            _liveBubble.Text = "The request failed: " + ex.Message;
            _liveBubble.Typing = string.Empty;
        }
        finally
        {
            _busy = false;
            _liveBubble = null;
            ScrollToEnd();
            RefreshChrome();
        }
    }

    private void SaveChat()
    {
        try
        {
            var turns = Messages
                .Where(message => message.Text.Length > 0)
                .Select(message => new ChatTurn
                {
                    Role = message.IsUser ? "user" : "assistant",
                    Content = message.Text,
                    At = DateTimeOffset.Now
                })
                .ToList();

            var title = Messages.FirstOrDefault(message => message.IsUser)?.Text ?? "Detached chat";

            if (title.Length > 48)
            {
                title = title[..48].TrimEnd() + "…";
            }

            var session = _chatHistory.Upsert(_sessionId, title, _viewModel.ActiveProviderName, turns);
            _sessionId = session.Id;

            SessionsList.ItemsSource = null;
            SessionsList.ItemsSource = _chatHistory.Sessions;
        }
        catch (Exception ex)
        {
            StatusLine.Text = "Could not save this chat: " + ex.Message;
        }
    }

    private void ScrollToEnd() => ChatScroll.ScrollToEnd();

    private void OnNewChat(object sender, RoutedEventArgs e)
    {
        if (_busy)
        {
            return;
        }

        Messages.Clear();
        _history.Clear();
        _sessionId = null;
        HistoryPanel.Visibility = Visibility.Collapsed;
        StatusLine.Text = "New conversation";
        Input.Focus();
    }

    private void OnToggleHistory(object sender, RoutedEventArgs e)
    {
        HistoryPanel.Visibility = HistoryPanel.Visibility == Visibility.Visible
            ? Visibility.Collapsed
            : Visibility.Visible;

        if (HistoryPanel.Visibility == Visibility.Visible)
        {
            SessionsList.ItemsSource = null;
            SessionsList.ItemsSource = _chatHistory.Sessions;
        }
    }

    private void OnSessionSelected(object sender, System.Windows.Controls.SelectionChangedEventArgs e)
    {
        if (SessionsList.SelectedItem is not ChatSession session || _busy)
        {
            return;
        }

        Messages.Clear();
        _history.Clear();

        foreach (var turn in session.Messages)
        {
            Messages.Add(new ChatBubble(turn.Role, turn.Content));

            _history.Add(string.Equals(turn.Role, "assistant", StringComparison.OrdinalIgnoreCase)
                ? AiMessage.Assistant(turn.Content)
                : AiMessage.User(turn.Content));
        }

        _sessionId = session.Id;
        HistoryPanel.Visibility = Visibility.Collapsed;
        StatusLine.Text = session.Title;
        ScrollToEnd();
    }

    private void OnHeaderDrag(object sender, MouseButtonEventArgs e)
    {
        if (e.ButtonState == MouseButtonState.Pressed)
        {
            DragMove();
        }
    }

    private void OnMinimise(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    private void OnClose(object sender, RoutedEventArgs e) => Close();
}
