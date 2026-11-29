using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.Lesefin.Data;

/// <summary>Short progress entry for the library view.</summary>
/// <param name="Fraction">Progress (0-1).</param>
/// <param name="Updated">Time of the last change (Unix ms).</param>
public sealed record ProgressSummary(double Fraction, long Updated);

/// <summary>Stores reading data as one JSON file per user in the plugin's data folder.</summary>
public sealed partial class UserStore
{
    private const int MaxSettingsBytes = 8 * 1024;
    private const int MaxCollections = 200;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly string _folder;
    private readonly ConcurrentDictionary<Guid, object> _locks = new();
    private readonly ConcurrentDictionary<Guid, UserFile> _cache = new();

    /// <summary>Initializes a new instance of the <see cref="UserStore"/> class.</summary>
    /// <param name="folder">Folder for the user files.</param>
    public UserStore(string folder)
    {
        _folder = folder;
    }

    /// <summary>Gets the stored data of one book.</summary>
    public BookData GetBook(Guid user, Guid book) =>
        Read(user, f => f.Books.TryGetValue(book.ToString("N"), out var b) ? b : new BookData());

    /// <summary>Merges device data into the stored data and returns the result.</summary>
    public BookData SaveBook(Guid user, Guid book, BookData incoming) =>
        Write(user, f =>
        {
            var key = book.ToString("N");
            if (!f.Books.TryGetValue(key, out var stored))
            {
                stored = new BookData();
                f.Books[key] = stored;
            }

            BookDataMerge.Merge(stored, incoming);
            return stored;
        });

    /// <summary>Gets the progress of all books of a user.</summary>
    public Dictionary<string, ProgressSummary> GetSummary(Guid user) =>
        Read(user, f => f.Books
            .Where(b => b.Value.Progress is not null)
            .ToDictionary(b => b.Key, b => new ProgressSummary(b.Value.Progress!.Fraction, b.Value.Progress.Updated)));

    /// <summary>Gets the reader settings (raw JSON object) or "{}".</summary>
    public string GetSettings(Guid user) => Read(user, f => f.Settings ?? "{}");

    /// <summary>Stores the reader settings. Only small JSON objects are accepted.</summary>
    public bool SaveSettings(Guid user, string json)
    {
        if (string.IsNullOrEmpty(json) || json.Length > MaxSettingsBytes)
        {
            return false;
        }

        try
        {
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
            {
                return false;
            }
        }
        catch (JsonException)
        {
            return false;
        }

        Write(user, f => f.Settings = json);
        return true;
    }

    /// <summary>Gets the collections.</summary>
    public List<Collection> GetCollections(Guid user) => Read(user, f => f.Collections);

    /// <summary>Replaces the collections.</summary>
    public List<Collection> SaveCollections(Guid user, List<Collection> list) =>
        Write(user, f => f.Collections = (list ?? new List<Collection>())
            .Where(c => c is not null && IdRegex().IsMatch(c.Id ?? string.Empty) && !string.IsNullOrWhiteSpace(c.Name))
            .Take(MaxCollections)
            .Select(c => new Collection
            {
                Id = c.Id,
                Name = c.Name.Trim().Length > 100 ? c.Name.Trim()[..100] : c.Name.Trim(),
                Books = (c.Books ?? new List<string>()).Where(b => Guid.TryParse(b, out _)).Distinct().Take(10000).ToList()
            })
            .ToList());

    private T Read<T>(Guid user, Func<UserFile, T> read)
    {
        lock (_locks.GetOrAdd(user, _ => new object()))
        {
            return read(Load(user));
        }
    }

    private T Write<T>(Guid user, Func<UserFile, T> change)
    {
        lock (_locks.GetOrAdd(user, _ => new object()))
        {
            var file = Load(user);
            var result = change(file);
            Directory.CreateDirectory(_folder);
            var path = PathOf(user);
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(file, Json));
            File.Move(tmp, path, true);
            return result;
        }
    }

    private UserFile Load(Guid user)
    {
        if (_cache.TryGetValue(user, out var cached))
        {
            return cached;
        }

        UserFile file;
        var path = PathOf(user);
        try
        {
            file = File.Exists(path) ? JsonSerializer.Deserialize<UserFile>(File.ReadAllText(path), Json) ?? new UserFile() : new UserFile();
        }
        catch (JsonException)
        {
            // Eine beschaedigte Datei wird beiseitegelegt statt die Daten still zu ueberschreiben.
            File.Move(path, path + ".broken-" + DateTime.UtcNow.ToString("yyyyMMddHHmmss"), true);
            file = new UserFile();
        }

        _cache[user] = file;
        return file;
    }

    private string PathOf(Guid user) => Path.Combine(_folder, user.ToString("N") + ".json");

    [GeneratedRegex("^[A-Za-z0-9_-]{1,64}$")]
    private static partial Regex IdRegex();

    private sealed class UserFile
    {
        public string? Settings { get; set; }

        public List<Collection> Collections { get; set; } = new();

        public Dictionary<string, BookData> Books { get; set; } = new();
    }
}
