using System.Text.Json;
using Jellyfin.Plugin.Lesefin.Data;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.Lesefin.Api;

/// <summary>Serves the reader files, the book files and the per-user reading data.</summary>
[ApiController]
[Route("Lesefin")]
public class LesefinController : ControllerBase
{
    private const int MaxBodyBytes = 4 * 1024 * 1024;

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    // Eingebettete Dateien, Schluessel immer mit "/" (beim Bauen unter Windows entstehen sonst "\").
    private static readonly Dictionary<string, string> Resources = typeof(Plugin).Assembly
        .GetManifestResourceNames()
        .GroupBy(n => n.Replace('\\', '/'), StringComparer.Ordinal)
        .ToDictionary(g => g.Key, g => g.First(), StringComparer.Ordinal);

    private readonly UserStore _store;
    private readonly IUserManager _users;
    private readonly ILibraryManager _library;

    /// <summary>Initializes a new instance of the <see cref="LesefinController"/> class.</summary>
    public LesefinController(UserStore store, IUserManager users, ILibraryManager library)
    {
        _store = store;
        _users = users;
        _library = library;
    }

    /// <summary>Gets the client script.</summary>
    [HttpGet("client.js")]
    [AllowAnonymous]
    [ResponseCache(Duration = 300)]
    public IActionResult ClientJs() => Embedded("web/lesefin.js");

    /// <summary>Gets the client stylesheet.</summary>
    [HttpGet("client.css")]
    [AllowAnonymous]
    [ResponseCache(Duration = 300)]
    public IActionResult ClientCss() => Embedded("web/lesefin.css");

    /// <summary>Gets a file of the reader library (foliate-js / PDF.js).</summary>
    /// <param name="path">Relative path inside the library.</param>
    [HttpGet("foliate/{**path}")]
    [AllowAnonymous]
    [ResponseCache(Duration = 86400)]
    public IActionResult Foliate(string path) =>
        path.Contains("..", StringComparison.Ordinal) ? NotFound() : Embedded("foliate/" + WithoutVersion(path));

    /// <summary>Removes the leading version segment (e.g. "v1.0.5.0/") the client adds so caches never mix versions.</summary>
    /// <param name="path">Requested path.</param>
    /// <returns>The path inside the library.</returns>
    public static string WithoutVersion(string path)
    {
        var slash = path.IndexOf('/', StringComparison.Ordinal);
        if (slash < 2 || path[0] != 'v')
        {
            return path;
        }

        var segment = path[1..slash];
        return segment.Split('.').All(p => p.Length > 0 && p.All(char.IsAsciiDigit)) ? path[(slash + 1)..] : path;
    }

    /// <summary>Gets the public client configuration.</summary>
    [HttpGet("Config")]
    [Authorize]
    public IActionResult Config()
    {
        var c = Plugin.Instance?.Configuration;
        return Json(new { accentColor = c?.AccentColor ?? "#0f6fde", replaceLibrary = c?.ReplaceLibrary ?? true });
    }

    /// <summary>Gets settings, collections and the progress of all books of the current user.</summary>
    [HttpGet("State")]
    [Authorize]
    public IActionResult State()
    {
        if (!TryUser(out var user))
        {
            return Unauthorized();
        }

        return Content(
            "{\"settings\":" + _store.GetSettings(user)
            + ",\"collections\":" + JsonSerializer.Serialize(_store.GetCollections(user), JsonOptions)
            + ",\"progress\":" + JsonSerializer.Serialize(_store.GetSummary(user), JsonOptions) + "}",
            "application/json");
    }

    /// <summary>Stores the reader settings of the current user.</summary>
    [HttpPost("Settings")]
    [Authorize]
    public async Task<IActionResult> SaveSettings()
    {
        if (!TryUser(out var user))
        {
            return Unauthorized();
        }

        var body = await ReadBody().ConfigureAwait(false);
        return body is not null && _store.SaveSettings(user, body) ? NoContent() : BadRequest();
    }

    /// <summary>Replaces the collections of the current user.</summary>
    /// <param name="list">The collections.</param>
    [HttpPost("Collections")]
    [Authorize]
    public IActionResult SaveCollections([FromBody] List<Collection> list) =>
        TryUser(out var user) ? Json(_store.SaveCollections(user, list)) : Unauthorized();

    /// <summary>Gets highlights, notes, bookmarks and position of one book.</summary>
    /// <param name="id">Book id.</param>
    [HttpGet("Book/{id}/Data")]
    [Authorize]
    public IActionResult GetData(Guid id) =>
        TryUser(out var user) ? Json(_store.GetBook(user, id)) : Unauthorized();

    /// <summary>Merges the data of a device into the stored data and returns the result.</summary>
    /// <param name="id">Book id.</param>
    /// <param name="data">The data of the device.</param>
    [HttpPost("Book/{id}/Data")]
    [Authorize]
    [RequestSizeLimit(MaxBodyBytes)]
    public IActionResult SaveData(Guid id, [FromBody] BookData data)
    {
        if (!TryUser(out var user))
        {
            return Unauthorized();
        }

        if (FindBook(user, id) is null)
        {
            return NotFound();
        }

        return Json(_store.SaveBook(user, id, data));
    }

    /// <summary>Streams the book file. Needs only access to the item, not the download permission.</summary>
    /// <param name="id">Book id.</param>
    [HttpGet("Book/{id}/File")]
    [Authorize]
    public IActionResult BookFile(Guid id)
    {
        if (!TryUser(out var user))
        {
            return Unauthorized();
        }

        var book = FindBook(user, id);
        if (book is null || string.IsNullOrEmpty(book.Path) || !System.IO.File.Exists(book.Path))
        {
            return NotFound();
        }

        var type = Path.GetExtension(book.Path).ToLowerInvariant() switch
        {
            ".epub" => "application/epub+zip",
            ".pdf" => "application/pdf",
            _ => "application/octet-stream"
        };

        // Privat, aber mit ETag/Last-Modified: beim erneuten Oeffnen antwortet der Server nur mit 304.
        Response.Headers["Cache-Control"] = "private, no-cache";
        return PhysicalFile(book.Path, type, enableRangeProcessing: true);
    }

    private Book? FindBook(Guid user, Guid id) => _library.GetItemById<Book>(id, user);

    // Ohne existierenden Benutzer prueft Jellyfin die Sichtbarkeit nicht, deshalb wird er hier verlangt.
    private bool TryUser(out Guid user)
    {
        var claim = User.FindFirst("Jellyfin-UserId")
                    ?? User.Claims.FirstOrDefault(c => c.Type.EndsWith("UserId", StringComparison.OrdinalIgnoreCase));
        user = claim is not null && Guid.TryParse(claim.Value, out var id) ? id : Guid.Empty;
        return user != Guid.Empty && _users.GetUserById(user) is not null;
    }

    private async Task<string?> ReadBody()
    {
        using var reader = new StreamReader(Request.Body);
        var buffer = new char[8 * 1024 + 1];
        var n = await reader.ReadBlockAsync(buffer, 0, buffer.Length).ConfigureAwait(false);
        return n >= buffer.Length ? null : new string(buffer, 0, n);
    }

    private ContentResult Json(object value) => Content(JsonSerializer.Serialize(value, JsonOptions), "application/json");

    private IActionResult Embedded(string name)
    {
        if (!Resources.TryGetValue(name, out var real))
        {
            return NotFound();
        }

        var stream = typeof(Plugin).Assembly.GetManifestResourceStream(real);
        if (stream is null)
        {
            return NotFound();
        }

        var type = Path.GetExtension(name).ToLowerInvariant() switch
        {
            ".js" or ".mjs" => "application/javascript; charset=utf-8",
            ".css" => "text/css; charset=utf-8",
            ".txt" => "text/plain; charset=utf-8",
            _ => "application/octet-stream"
        };
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return File(stream, type);
    }
}
