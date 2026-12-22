# urldex design

## Intent

Given a URL, tell what it points to: the **service** (GitHub, Jira, Google Docs, …), the **type** of the thing at that URL (a pull request, an issue, a document, a message, …), and a short **label** a person can read in place of the URL (`acme/web#42`).

Apps that show links to people need this: a chat client that draws link chips, a panel that groups the links an answer named, a note app that shows `ABC-123` instead of a Jira URL. Each of them writes its own table today, usually for GitHub and one or two trackers, and stops there. urldex is that table, written once, as data any language can read.

The first consumer is a link panel in a desktop app, which groups the links in a text by service and names a bare URL by its label.

## Goals

- Data only: JSON files and a JSON Schema. No package for any language is required to use it.
- Decide service, type, and label from the URL string alone, offline, with no request to the service.
- Answer as far as the URL tells and no further. A URL on a service's app gives the service; the type comes only when the URL says it for certain; the label comes only when the URL holds something a person can read.
- One type vocabulary shared across services, so a consumer can group or draw icons by type without knowing services.
- Every pattern ships with example URLs and the result they must give, so the data checks itself and any implementation can check itself against it.

## Non-goals

- Fetching anything: page titles, oEmbed, favicons, logos.
- Classifying arbitrary websites (news, shops, blogs). A URL no service claims gives no result.
- Grouping by company (Google, Atlassian). Decided on 2026-11-27: the unit is the product a person works in; a `company` field can be added later as a minor change if a consumer needs it.
- Translating display names. Names are in English.

## Anti-goals

- A result that is wrong is worse than a result that says less. A type given to a marketing page, or a label that shows the wrong number, makes the data untrustworthy.
- Patterns a reader cannot review. The data grows by outside contributions; a pattern has to be checkable by reading it.
- Data that only one language can evaluate.

## Constraints

- Constraint: URLPattern is a WHATWG standard, built into Chrome 95, Firefox 142, Safari 26 (Baseline since 2025-09), Node 24 (global), and Deno. Outside JavaScript there are implementations for Rust (`denoland/rust-urlpattern`), Python (`urlpattern` on PyPI, built on the Rust one), Go (`dunglas/go-urlpattern`), and C++ (Ada).
- Constraint: A URLPattern regexp group (`:number(\\d+)`) is evaluated with JavaScript regular expressions, so its meaning depends on the host language's regex dialect.
- Constraint (checked on Node 26.13.1):
  - A pattern given as one string matches any query and fragment when the string names neither.
  - The pathname must match whole: `https://github.com/:owner/:repo/pull/:number` does not match `…/pull/42/files`; `…/pull/:number{/*}?` matches both.
  - Hostnames compare case-insensitively.
  - Group values come back still percent-encoded (`42%20x`).
  - `{/*}?` cannot follow a hostname: `https://github.com{/*}?` does not parse. `https://github.com/*` matches the root and every path.
  - A search pattern matches the whole query string in order, so one parameter among others in any order (`?t=x&node-id=1-2`) cannot be read with it.
- Constraint: Services reserve top-level paths for their own pages (`github.com/features`, `/pricing`, `/settings`, …), hundreds of them, and add more without notice. A pattern whose path is groups only (`https://github.com/:owner/:repo`) matches those pages too.
- Constraint: A runtime without npm packages or a `URLPattern` global bundles the data as a module file and a URLPattern polyfill (`urlpattern-polyfill`, MIT).

## Approaches

**Pattern syntax.** Decision: URLPattern, chosen on 2026-11-27 among three:

| Approach | GitHub pull request | Trade-off |
| --- | --- | --- |
| URLPattern | `https://github.com/:owner/:repo/pull/:number` | A web standard with implementations in most languages; readable. Implementations outside browsers are young. |
| Regular expressions with named groups | `^https://github\.com/(?<owner>[^/]+)/(?<repo>[^/]+)/pull/(?<number>\d+)` | Runs everywhere, but dialects differ and escaping makes review hard. |
| Own mini syntax (host list + path template) | `hosts: ["github.com"], path: "/{owner}/{repo}/pull/{number}"` | Easiest to implement, but grows into a partial copy of URLPattern as soon as a service needs query or fragment rules. |

RFC 6570 URI Templates define how to build a URL from values, not how to match one, and oEmbed's `*` schemes cannot extract values; neither was a candidate.

**File format.** Decision: JSON validated by JSON Schema, chosen on 2026-11-27 over YAML (converted to JSON for release) and TOML. Basis: every language reads JSON with its standard library, and JSON Schema validates contributions in CI.

**Using an existing dataset or API.** Not taken. v2fly `domain-list-community` (MIT, 1,558 lists) maps domains to companies for traffic routing and has no display names, no types, and no documentation-site split. oEmbed's provider list (411 providers) covers media sites, not work tools. Brand data APIs (Context.dev, formerly Brand.dev) answer per domain over the network and return companies, not products.

**Patterns whose path is groups only.** Decision: such a pattern is not allowed where the service also serves its own pages at those paths. GitHub repositories and user pages get the service and no type. Decided on 2026-11-27, over listing every reserved path in an exclusion field.
- Basis: an exclusion list is never known to be complete, and each path the service adds gives wrong types until someone notices.
- Cost: `github.com/acme/web` gives `{ service: github }` with no type.

## Data model

Decided on 2026-11-27: the names `service`, `type`, and `label`, the repository name, one level of service per product, and the three decisions in Matching. The rest is open to change.

### A service

One file per service, `services/<id>.json`:

```json
{
  "id": "github",
  "name": "GitHub",
  "homepage": "https://github.com",
  "patterns": ["https://github.com/*"],
  "types": [
    {
      "type": "code/pull-request",
      "patterns": ["https://github.com/:owner/:repo/pull/:number{/*}?"],
      "label": "{owner}/{repo}#{number}",
      "examples": [
        { "url": "https://github.com/acme/web/pull/42", "label": "acme/web#42" },
        { "url": "https://github.com/acme/web/pull/42/files", "label": "acme/web#42" }
      ]
    }
  ],
  "examples": [
    { "url": "https://github.com/acme/web/wiki" },
    { "url": "https://github.com/features/actions" }
  ],
  "nonExamples": ["https://docs.github.com/en/actions"]
}
```

| Field | Meaning |
| --- | --- |
| `id` | Identifier from the product's current name, kebab-case. Never reused for another service. |
| `name` | Display name of the product. |
| `homepage` | The product's URL, for people reading the data. |
| `patterns` | URLPatterns covering every page of the product's app. Documentation and marketing hosts are left out. |
| `types` | Ordered list of type entries. |
| `types[].type` | A value from the type vocabulary. |
| `types[].patterns` | One or more URLPattern strings. Every URL they match is of this type. |
| `types[].search` | Optional map from a group name to a query parameter name, for values URLPattern cannot read (see Matching). |
| `types[].label` | Optional label template. Left out when the URL holds nothing a person can read (a Google Docs id, a Slack channel id). |
| `types[].examples` | URLs this entry must match, each with the label it must give, or no label. At least one. |
| `examples` | URLs that must give this service and no type. |
| `nonExamples` | URLs near this service that must give no result: documentation, status, and marketing hosts. |

Decision: `id` and `name` follow the product's current name; when the product is renamed, both change with it and the old hosts stay in its `patterns` (Coda is `superhuman-docs`). Decided on 2026-11-30.

A product is one service even when it shares a host with another: `jira` and `confluence` on `:site.atlassian.net` (Confluence under `/wiki`), `figma` and `figjam` on `www.figma.com` (FigJam under `/board`), and `google-docs`, `google-sheets`, `google-slides` on `docs.google.com`, and `sharepoint`, `onedrive`, `microsoft-word`, `microsoft-excel`, `microsoft-powerpoint`, `microsoft-loop` on `*.sharepoint.com` (Office share links under `/:w:/`, `/:x:/`, `/:p:/`, Loop under `/:fl:/`; OneDrive on the `-my` host). Service `patterns` tell them apart by path.

### The type vocabulary

A type is one string, `<domain>/<kind>`: `code/pull-request`, `work/issue`, `ops/error`. The domain says which area of work the object belongs to; the kind says what it is there. A consumer groups by the part before the slash and compares whole strings.

Decision: two levels in one string, the shape of MIME types (RFC 6838) and Open Graph's `video.movie`, chosen on 2026-11-30.
- Basis: a kind needs to be unique only within its domain, so different areas can use their own word for their own concept (a spreadsheet-like base in `data`, an infrastructure database elsewhere); and a consumer that does not know a kind still knows its domain.
- Basis for one string over a separate field: the string alone identifies the type, so comparing types cannot mix two domains by mistake.
- Cost: renaming a domain renames every type in it (a major change).

`types.json` lists every domain and every type with display names; the schema checks the shape, and the CI catalog check closes the set: every `types[].type` of a service must be listed. A new type or domain comes by pull request.

```json
{
  "domains": { "code": { "name": "Code" }, "work": { "name": "Work" } },
  "types": { "code/pull-request": { "name": "Pull request" }, "work/issue": { "name": "Issue" } }
}
```

Two naming rules, applied within a domain:

- One concept across services gets one name, the one most tools use. A GitLab merge request is a `code/pull-request`.
- The same word for different concepts gets different names. A Sentry "issue" is a group of errors, so it is an `ops/error`, not a `work/issue`.

The domains and their types were decided on 2026-11-30, and `code/notebook`, `data/dataset`, `data/chart`, `data/dashboard`, and `ops/feature-flag` on 2026-12-01, and `code/source-directory` and `code/comparison` on 2026-12-22:

| Domain | Type | Examples |
| --- | --- | --- |
| `code` | `code/pull-request` | GitHub pull requests, GitLab merge requests, Bitbucket pull requests |
| | `code/commit` | Commits |
| | `code/source-file` | A file or line at a ref (`/blob/…#L12`) |
| | `code/source-directory` | A directory at a ref (`/tree/…`) |
| | `code/comparison` | Two refs compared (`/compare/main...x`) |
| | `code/release` | Releases, tags |
| | `code/workflow-run` | GitHub Actions runs, GitLab pipelines |
| | `code/snippet` | GitHub Gists, sourcehut pastes |
| | `code/package` | npm, PyPI, crates.io, RubyGems, NuGet packages; Maven Central artifacts; Docker Hub images |
| | `code/notebook` | Google Colab, Kaggle notebooks |
| `work` | `work/issue` | GitHub, GitLab, Linear, Jira issues; Asana tasks; Trello cards |
| | `work/project` | Linear, Jira, GitHub projects |
| `doc` | `doc/document` | Notion pages (databases included, since Notion URLs do not tell them apart), Google Docs, Confluence pages |
| | `doc/presentation` | Google Slides |
| | `doc/form` | Google Forms, Airtable forms |
| `data` | `data/spreadsheet` | Google Sheets, Smartsheet sheets |
| | `data/database` | Airtable bases and tables |
| | `data/dataset` | Hugging Face, Kaggle datasets |
| | `data/chart` | PostHog insights, Amplitude charts, Mixpanel Insights reports |
| | `data/dashboard` | Mixpanel boards, PostHog dashboards, Smartsheet dashboards |
| `storage` | `storage/folder` | Google Drive, Dropbox, Box, OneDrive, SharePoint folders |
| | `storage/file` | Other files in Google Drive, Dropbox, Box |
| `design` | `design/design` | Figma, Canva, Penpot design files; Framer projects; Zeplin screens |
| | `design/whiteboard` | FigJam, Miro, Mural boards; Excalidraw, tldraw drawings |
| | `design/prototype` | Figma, Penpot prototypes |
| | `design/diagram` | Lucidchart diagrams |
| `chat` | `chat/message` | Slack, Discord, Microsoft Teams, Google Chat, Zulip, Telegram, Mattermost messages; Slack and Google Chat thread links included |
| | `chat/channel` | Slack, Discord, Microsoft Teams, Mattermost channels; Google Chat spaces |
| `calendar` | `calendar/event` | Google Calendar events |
| | `calendar/meeting` | Zoom, Google Meet, Microsoft Teams meeting links |
| `media` | `media/video` | YouTube, Loom, Vimeo, Wistia videos; Twitch VODs and clips |
| `ops` | `ops/error` | Sentry, PostHog, Firebase Crashlytics issues; BugSnag errors; Rollbar items |
| | `ops/dashboard` | Grafana, Datadog, New Relic dashboards; Honeycomb boards |
| | `ops/incident` | PagerDuty, incident.io, Opsgenie incidents |
| | `ops/feature-flag` | LaunchDarkly, PostHog feature flags |
| `community` | `community/question` | Stack Overflow questions |
| | `community/discussion` | GitHub Discussions |
| `ai` | `ai/conversation` | claude.ai, ChatGPT, Gemini conversations; Perplexity threads |

A repository or a user page is not a type yet: on the services named here its pattern would be groups only. A type for it can come with a service that marks it in the path.

## Matching

Given a URL:

1. Parse it with the WHATWG URL parser. A string that does not parse, or a scheme other than `http` and `https`, gives no result.
2. Find the service whose `patterns` match. No URL may match two services; CI checks this with every example. None matches: no result.
3. Try that service's type entries in order, and each entry's patterns in order. For a pattern that matches, read each `search` entry's query parameter with `URLSearchParams`; if one is missing or empty, go on with the next pattern. The first pattern that passes decides the type. None passes: the result is the service alone.
4. Collect the group values from every URLPattern component, percent-decoded (a malformed percent escape keeps the raw value), and the `search` values. A group name appears in at most one component of a pattern.
5. If the entry has a label template, fill it.

The result:

```
https://github.com/acme/web/pull/42   → { service: "github", type: "code/pull-request", label: "acme/web#42", groups: { owner, repo, number } }
https://docs.google.com/document/d/…  → { service: "google-docs", type: "doc/document", groups: { id } }
https://github.com/acme/web/wiki      → { service: "github" }
https://docs.github.com/en/actions    → no result
```

Rules for patterns, checked in CI where they can be:

- A regexp group holds one ASCII character class followed by `+` or a fixed count `{N}`, nothing else: `:number([0-9]+)`, `:sha([0-9a-f]+)`, `:id([0-9a-f]{32})`. A negated class (`[^/]`) and an escape inside the class are not ASCII classes and are rejected. Decision: URLPattern's regexp groups are used this far (2026-11-27), so a numeric slot rejects `issues/new` and `pull/42.diff`. Basis: an ASCII class means the same in every regex dialect; `\d` does not (Rust's `regex` crate matches Unicode digits with it).
- Every URL a type pattern matches is of that type. A pattern whose path is groups only is allowed only where the service serves nothing else at those paths (`https://youtu.be/:id`), and the reserved paths on the same host go in the service's `examples`, since they give the service alone.
- Type patterns lie inside their service's `patterns`: every type example also matches the service.
- Patterns name the scheme and host explicitly. Hosts with a tenant part use a named group: `https://:site.atlassian.net/browse/:key`.
- Patterns end in `{/*}?` where deeper pages of the same object exist, and in `{/}?` otherwise, so a trailing slash gives the same result. A pattern may also end in `/*` right after a fixed path segment, when every page under it is the same object (a share-link prefix).

## Label template

Two forms, taken from RFC 6570 URI Template syntax:

| Form | Inserts | Example |
| --- | --- | --- |
| `{name}` | The group value | `{owner}/{repo}#{number}` |
| `{name:N}` | The first N characters of the group value | `{sha:7}` |

Values are inserted percent-decoded, unlike RFC 6570 expansion, because a label is text for people, not a URL. A slug that is already in the URL is used as it is (`My-File-Name`); a template does not rewrite it. Every name in a template must be a group of each of the entry's patterns or a `search` key; CI checks it.

## Repository layout

```
services/<id>.json
types.json
schemas/service.schema.json
schemas/types.schema.json
SPEC.md              matching and label rules, for implementers
tools/               the CI check and the build, in one language
```

## Distribution

Decision: two channels, chosen on 2026-11-27.

- **GitHub Releases.** Each tag attaches `urldex.json`, every service and the vocabulary in one file, and the schemas.
- **npm, data only.** A package holding the same JSON and schemas, with no code, the way `mime-db` ships its data. JavaScript users get version ranges and update notices from their tools.

Other languages get no package from this project; a wrapper for one is left to its users, as with the Public Suffix List. No other URL is documented as a place to fetch the data. Schema `$id` values are absolute URIs under the repository and are not promised to resolve.

Both channels carry the same version, under SemVer:

- Major: a type is removed or renamed; a service is split, merged, removed, or its `id` changes; the result shape changes.
- Minor: a service, a type, or an optional field is added.
- Patch: a pattern or label is fixed.

## Validation

CI runs on every pull request:

- Each file validates against its schema.
- Each type example gives exactly its service, type, and label, or no label where it lists none.
- Each service example gives its service and no type; each non-example gives no result.
- No example of one service matches another service.
- Every regexp group is one ASCII character class with `+` or `{N}`; every label name is a required group of its patterns.

The check is written in one language. The examples are the conformance suite for any other implementation.

## License

Decision: CC0-1.0 for the data, so anyone can embed it without attribution; simple-icons publishes its data the same way.

## First release

- About 100–150 services that developers and product teams link to, chosen for how widely they are used, not from one person's history.
- Each service covers its main work objects first; rarer pages can follow.

## The first consumer

A link panel in a desktop app replaces its own host table with this data:

- It groups web links by service.
- It names a bare URL by its label, and keeps its present host-and-path form when the result has no label.

## Left to the builder

- The language of the CI check and its tests.
- The exact JSON Schema wording and error messages.
- Which services and types make the first 100–150, within the scope above.
- How a service whose work objects live on customer-owned hosts (self-hosted GitLab, Jira Data Center) is handled; the first release covers cloud hosts only.
- How `http:`, `www.`, and short hosts (`youtu.be`) are written in patterns.
