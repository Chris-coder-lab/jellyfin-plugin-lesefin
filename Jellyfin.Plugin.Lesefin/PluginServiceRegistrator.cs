using Jellyfin.Plugin.Lesefin.Data;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Jellyfin.Plugin.Lesefin;

/// <summary>Registers the plugin services.</summary>
public class PluginServiceRegistrator : IPluginServiceRegistrator
{
    /// <inheritdoc />
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddSingleton(_ => new UserStore(Path.Combine(Plugin.Instance!.DataFolderPath, "users")));
        serviceCollection.AddTransient<IStartupFilter, IndexInjectionStartupFilter>();
    }
}
