using Jellyfin.Plugin.Lesefin.Api;
using Xunit;

namespace Jellyfin.Plugin.Lesefin.Tests;

public class FoliatePathTests
{
    [Theory]
    [InlineData("v1.0.5.0/view.js", "view.js")]
    [InlineData("v1.0.5.0/vendor/pdfjs/pdf.mjs", "vendor/pdfjs/pdf.mjs")]
    [InlineData("vendor/zip.js", "vendor/zip.js")]
    [InlineData("view.js", "view.js")]
    public void VersionSegmentIsRemoved(string path, string expected) =>
        Assert.Equal(expected, LesefinController.WithoutVersion(path));
}
