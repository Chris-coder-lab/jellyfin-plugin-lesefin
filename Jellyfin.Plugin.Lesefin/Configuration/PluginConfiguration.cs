using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.Lesefin.Configuration;

/// <summary>Server-side settings of the plugin.</summary>
public class PluginConfiguration : BasePluginConfiguration
{
    /// <summary>Gets or sets the accent colour (hex).</summary>
    public string AccentColor { get; set; } = "#0f6fde";

    /// <summary>Gets or sets a value indicating whether Lesefin replaces the book library page.</summary>
    public bool ReplaceLibrary { get; set; } = true;
}
