using Jellyfin.Plugin.Lesefin.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;

namespace Jellyfin.Plugin.Lesefin;

/// <summary>Lesefin plugin entry point.</summary>
public class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    /// <summary>Initializes a new instance of the <see cref="Plugin"/> class.</summary>
    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer)
        : base(applicationPaths, xmlSerializer)
    {
        Instance = this;
    }

    /// <summary>Gets the current plugin instance.</summary>
    public static Plugin? Instance { get; private set; }

    /// <inheritdoc />
    public override string Name => "Lesefin";

    /// <inheritdoc />
    public override Guid Id => Guid.Parse("4c7e2b1d-9a5f-4e83-b6d2-1f0a8c3e5d97");

    /// <inheritdoc />
    public override string Description => "E-Book-Reader fuer die Buecher-Bibliothek: EPUB und PDF lesen, markieren, Notizen, Lesezeichen und Fortschritt auf allen Geraeten.";

    /// <inheritdoc />
    public IEnumerable<PluginPageInfo> GetPages()
    {
        yield return new PluginPageInfo
        {
            Name = Name,
            EmbeddedResourcePath = $"{GetType().Namespace}.Configuration.configPage.html"
        };
    }
}
