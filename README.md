# urldex

A catalog that maps a URL to a **service**, a **type**, and a **label**, as data.

```
https://github.com/acme/web/pull/42
→ { "service": "github", "type": "code/pull-request", "label": "acme/web#42", "groups": { "number": "42", "repo": "web", "owner": "acme" } }
```

The catalog is JSON validated by JSON Schema. Any language can read it, and it decides from the URL string alone, offline. It never makes a request to the service.

## What a result looks like

A result says as much as the URL tells and no more.

| URL | Result |
| --- | --- |
| `https://github.com/acme/web/pull/42` | `{ "service": "github", "type": "code/pull-request", "label": "acme/web#42", "groups": { "number": "42", "repo": "web", "owner": "acme" } }` |
| `https://docs.google.com/document/d/1AbC/edit` | `{ "service": "google-docs", "type": "doc/document", "groups": { "id": "1AbC" } }` |
| `https://github.com/acme/web/wiki` | `{ "service": "github" }` |
| `https://docs.github.com/en/actions` | no result |

- A pull request URL holds a readable name, so it gets a label.
- A Google Docs URL holds only an opaque id, so it gets a type and no label.
- A GitHub wiki page is on the service's app, but nothing in the URL says it is a certain type, so it gets the service alone.
- A documentation host belongs to no service's app, so it gets no result.

`groups` holds the values the URL pattern read, so a consumer can build its own text.

A type is a string `<domain>/<kind>` such as `code/pull-request` or `work/issue`. The domains and types are listed in `types.json`.

## Get the data

- Download `urldex.json` from the [latest GitHub release](https://github.com/chatoo2412/urldex/releases/latest). It holds the version, the domains, the types, and every service in one file. The release also carries `types.json` and the schemas.
- Or install the data-only npm package, which holds the same files and no code:

  ```sh
  npm install urldex
  ```

Both carry the same version, under SemVer.

## Use the data

[SPEC.md](./SPEC.md) states how to turn a URL into a result: the matching steps, the pattern rules, and the label template. The patterns are [URLPattern](https://urlpattern.spec.whatwg.org/) strings. The example URLs in `services/*.json` double as a conformance suite for any implementation.

## Contribute a service

Add `services/<id>.json`, run `npm test`, and open a pull request. The tests check the file against its schema and run every example through the matcher. [SPEC.md](./SPEC.md) states the rules a service file must follow, and [DESIGN.md](./DESIGN.md) holds the data model, the type vocabulary, and the reasons behind them. A new type or domain is added to `types.json` in the same pull request.

Development needs Node 24.2 or later.

## License

[CC0 1.0](./LICENSE). Use the data without attribution.
