using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.Lesefin.Data;

/// <summary>Reading position within a book.</summary>
public sealed class Progress
{
    /// <summary>Gets or sets the EPUB CFI of the current page.</summary>
    public string Cfi { get; set; } = string.Empty;

    /// <summary>Gets or sets the progress through the whole book (0-1).</summary>
    public double Fraction { get; set; }

    /// <summary>Gets or sets the client time of the change (Unix ms).</summary>
    public long Updated { get; set; }
}

/// <summary>A highlight, note or bookmark.</summary>
public sealed class Mark
{
    /// <summary>Gets or sets the id chosen by the client.</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>Gets or sets the EPUB CFI (range for highlights, point for bookmarks).</summary>
    public string Cfi { get; set; } = string.Empty;

    /// <summary>Gets or sets the marked text or the bookmark excerpt.</summary>
    public string? Text { get; set; }

    /// <summary>Gets or sets the highlight colour name.</summary>
    public string? Color { get; set; }

    /// <summary>Gets or sets the user's note.</summary>
    public string? Note { get; set; }

    /// <summary>Gets or sets the chapter label.</summary>
    public string? Label { get; set; }

    /// <summary>Gets or sets the progress fraction of the mark, used for sorting.</summary>
    public double Fraction { get; set; }

    /// <summary>Gets or sets the creation time (Unix ms).</summary>
    public long Created { get; set; }

    /// <summary>Gets or sets the time of the last change (Unix ms).</summary>
    public long Updated { get; set; }

    /// <summary>Gets or sets a value indicating whether the mark was deleted (kept so other devices learn about it).</summary>
    public bool Deleted { get; set; }
}

/// <summary>Everything a user stored for one book.</summary>
public sealed class BookData
{
    /// <summary>Gets or sets the reading position.</summary>
    public Progress? Progress { get; set; }

    /// <summary>Gets or sets the bookmarks.</summary>
    public List<Mark> Bookmarks { get; set; } = new();

    /// <summary>Gets or sets the highlights and notes.</summary>
    public List<Mark> Annotations { get; set; } = new();
}

/// <summary>A user's book collection.</summary>
public sealed class Collection
{
    /// <summary>Gets or sets the id.</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>Gets or sets the name.</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Gets or sets the book ids (N format).</summary>
    public List<string> Books { get; set; } = new();
}

/// <summary>Merges data from a device into the stored data. Per entry the newer change wins.</summary>
public static partial class BookDataMerge
{
    /// <summary>Maximum note length.</summary>
    public const int MaxNote = 10000;

    private const int MaxText = 2000;
    private const int MaxCfi = 2000;
    private const int MaxLabel = 300;
    private const int MaxMarks = 5000;

    private static readonly HashSet<string> Colors = new(StringComparer.Ordinal) { "yellow", "green", "blue", "pink", "orange", "underline" };

    /// <summary>Merges <paramref name="incoming"/> into <paramref name="target"/>.</summary>
    /// <param name="target">Stored data, changed in place.</param>
    /// <param name="incoming">Data sent by a device.</param>
    public static void Merge(BookData target, BookData incoming)
    {
        var p = incoming.Progress;
        if (p is not null && IsCfi(p.Cfi) && (target.Progress is null || p.Updated > target.Progress.Updated))
        {
            target.Progress = new Progress { Cfi = p.Cfi, Fraction = Math.Clamp(p.Fraction, 0, 1), Updated = p.Updated };
        }

        target.Bookmarks = MergeList(target.Bookmarks, incoming.Bookmarks);
        target.Annotations = MergeList(target.Annotations, incoming.Annotations);
    }

    private static List<Mark> MergeList(List<Mark> stored, List<Mark>? incoming)
    {
        var map = stored.ToDictionary(m => m.Id, StringComparer.Ordinal);
        foreach (var m in incoming ?? new List<Mark>())
        {
            var clean = Clean(m);
            if (clean is not null && (!map.TryGetValue(clean.Id, out var old) || clean.Updated > old.Updated))
            {
                map[clean.Id] = clean;
            }
        }

        return map.Values.OrderBy(m => m.Created).TakeLast(MaxMarks).ToList();
    }

    private static Mark? Clean(Mark m)
    {
        if (m is null || !IdRegex().IsMatch(m.Id ?? string.Empty) || !IsCfi(m.Cfi))
        {
            return null;
        }

        if (m.Color is not null && !Colors.Contains(m.Color))
        {
            return null;
        }

        return new Mark
        {
            Id = m.Id!,
            Cfi = m.Cfi,
            Text = Cut(m.Text, MaxText),
            Color = m.Color,
            Note = Cut(m.Note, MaxNote),
            Label = Cut(m.Label, MaxLabel),
            Fraction = Math.Clamp(m.Fraction, 0, 1),
            Created = m.Created,
            Updated = m.Updated,
            Deleted = m.Deleted
        };
    }

    private static bool IsCfi(string? cfi) =>
        !string.IsNullOrEmpty(cfi) && cfi.Length <= MaxCfi && cfi.StartsWith("epubcfi(", StringComparison.Ordinal);

    private static string? Cut(string? s, int max) => s is null || s.Length <= max ? s : s[..max];

    [GeneratedRegex("^[A-Za-z0-9_-]{1,64}$")]
    private static partial Regex IdRegex();
}
