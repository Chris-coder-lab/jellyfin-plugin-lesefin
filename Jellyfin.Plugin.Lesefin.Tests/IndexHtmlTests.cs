using Xunit;

namespace Jellyfin.Plugin.Lesefin.Tests;

public class IndexHtmlTests
{
    [Fact]
    public void AddsScriptOnce_AlsoNextToOtherPlugins()
    {
        var html = "<html><head></head><body><script src=\"../MusicLook/client.js\"></script></body></html>";

        var once = IndexHtml.Inject(html, "1.0.0.0");
        var twice = IndexHtml.Inject(once, "1.0.0.0");

        Assert.Contains("../Lesefin/client.js?v=1.0.0.0", once);
        Assert.Contains("../MusicLook/client.js", once);
        Assert.Same(once, twice);
    }

    [Theory]
    [InlineData("/web/", true)]
    [InlineData("/jellyfin/web/index.html", true)]
    [InlineData("/web/main.js", false)]
    [InlineData(null, false)]
    public void RecognisesStartPage(string? path, bool expected) => Assert.Equal(expected, IndexHtml.IsIndexPath(path));
}
