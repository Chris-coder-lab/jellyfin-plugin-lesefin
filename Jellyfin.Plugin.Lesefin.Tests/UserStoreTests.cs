using Jellyfin.Plugin.Lesefin.Data;
using Xunit;

namespace Jellyfin.Plugin.Lesefin.Tests;

public sealed class UserStoreTests : IDisposable
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "lesefin-test-" + Guid.NewGuid().ToString("N"));

    public void Dispose()
    {
        if (Directory.Exists(_dir))
        {
            Directory.Delete(_dir, true);
        }
    }

    [Fact]
    public void ProgressSurvivesRestart_AndIsSeparatedPerUser()
    {
        var user1 = Guid.NewGuid();
        var user2 = Guid.NewGuid();
        var book = Guid.NewGuid();

        new UserStore(_dir).SaveBook(user1, book, new BookData { Progress = new Progress { Cfi = "epubcfi(/6/2)", Fraction = 0.42, Updated = 5 } });

        var fresh = new UserStore(_dir);   // neuer Serverstart
        Assert.Equal(0.42, fresh.GetBook(user1, book).Progress!.Fraction);
        Assert.Null(fresh.GetBook(user2, book).Progress);
        Assert.Equal(0.42, fresh.GetSummary(user1)[book.ToString("N")].Fraction);
    }

    [Fact]
    public void SettingsAndCollectionsAreStored()
    {
        var user = Guid.NewGuid();
        var store = new UserStore(_dir);
        store.SaveSettings(user, "{\"fontSize\":20}");
        store.SaveCollections(user, new List<Collection> { new() { Id = "c1", Name = "Urlaub", Books = { Guid.NewGuid().ToString("N") } } });

        var fresh = new UserStore(_dir);
        Assert.Equal("{\"fontSize\":20}", fresh.GetSettings(user));
        Assert.Equal("Urlaub", fresh.GetCollections(user).Single().Name);
    }

    [Fact]
    public void BrokenSettingsJsonIsRejected()
    {
        var store = new UserStore(_dir);
        Assert.False(store.SaveSettings(Guid.NewGuid(), "{kaputt"));
        Assert.False(store.SaveSettings(Guid.NewGuid(), "[1,2]"));
    }
}
