using Jellyfin.Plugin.Lesefin.Data;
using Xunit;

namespace Jellyfin.Plugin.Lesefin.Tests;

public class BookDataMergeTests
{
    private static Mark M(string id, long updated, string? color = "yellow", bool deleted = false) =>
        new() { Id = id, Cfi = "epubcfi(/6/4!/4/2,/1:0,/1:5)", Text = "Hallo", Color = color, Created = 1, Updated = updated, Deleted = deleted };

    [Fact]
    public void NewerProgressWins_OlderIsIgnored()
    {
        var server = new BookData { Progress = new Progress { Cfi = "epubcfi(/6/2)", Fraction = 0.5, Updated = 200 } };

        BookDataMerge.Merge(server, new BookData { Progress = new Progress { Cfi = "epubcfi(/6/4)", Fraction = 0.1, Updated = 100 } });
        Assert.Equal("epubcfi(/6/2)", server.Progress!.Cfi);

        BookDataMerge.Merge(server, new BookData { Progress = new Progress { Cfi = "epubcfi(/6/8)", Fraction = 0.7, Updated = 300 } });
        Assert.Equal("epubcfi(/6/8)", server.Progress!.Cfi);
        Assert.Equal(0.7, server.Progress.Fraction);
    }

    [Fact]
    public void HighlightsFromTwoDevicesAreKept_NewerEditWins()
    {
        var server = new BookData { Annotations = { M("a", 10), M("b", 10) } };
        var incoming = new BookData { Annotations = { M("b", 20, "green"), M("c", 5) } };

        BookDataMerge.Merge(server, incoming);

        Assert.Equal(new[] { "a", "b", "c" }, server.Annotations.Select(a => a.Id).OrderBy(x => x));
        Assert.Equal("green", server.Annotations.Single(a => a.Id == "b").Color);
    }

    [Fact]
    public void DeletionIsKeptAsTombstone_AndNotRevivedByOlderCopy()
    {
        var server = new BookData { Annotations = { M("a", 10) } };
        BookDataMerge.Merge(server, new BookData { Annotations = { M("a", 20, deleted: true) } });
        BookDataMerge.Merge(server, new BookData { Annotations = { M("a", 10) } });

        Assert.True(server.Annotations.Single().Deleted);
    }

    [Fact]
    public void InvalidEntriesAreDropped()
    {
        var server = new BookData();
        var bad = new BookData
        {
            Annotations =
            {
                new Mark { Id = "../x", Cfi = "epubcfi(/6)", Updated = 1 },
                new Mark { Id = "ok", Cfi = string.Empty, Updated = 1 },
                new Mark { Id = "farbe", Cfi = "epubcfi(/6)", Color = "javascript:alert(1)", Updated = 1 },
            }
        };

        BookDataMerge.Merge(server, bad);

        Assert.Empty(server.Annotations);
    }

    [Fact]
    public void LongNotesAreCut()
    {
        var server = new BookData();
        var m = M("a", 1);
        m.Note = new string('x', BookDataMerge.MaxNote + 50);

        BookDataMerge.Merge(server, new BookData { Annotations = { m } });

        Assert.Equal(BookDataMerge.MaxNote, server.Annotations.Single().Note!.Length);
    }
}
