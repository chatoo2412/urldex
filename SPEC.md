# urldex specification

For implementers in any language. This document states how to turn a URL into a result using the catalog (`urldex.json`, or the files under `services/`). The data model is in [DESIGN.md](./DESIGN.md).

## Data

The catalog holds a list of services and a vocabulary of types. The bundle `urldex.json` has the top-level keys `{ version, domains, types, services }`. Its top-level `types` is the vocabulary map; `services[].types` is a service's ordered list of type entries.

A service has `id`, `name`, `homepage`, `patterns`, and an ordered list `types`. Each entry in `types` has a `type`, one or more `patterns`, an optional `search` map, and an optional `label` template.

A type is a string `<domain>/<kind>` (`code/pull-request`). Compare types as whole strings. A consumer that does not know a kind can still group by the part before the slash.

## Patterns

Every pattern is a [URLPattern](https://urlpattern.spec.whatwg.org/) string. URLPattern is the pattern language: evaluate patterns with a URLPattern implementation, not by translating them to another syntax.

Rules the data follows:

- The scheme and the host are written out. A tenant part of a host is a named group: `https://:site.atlassian.net/browse/:key`.
- A pattern given as one string matches any query and fragment when the string names neither.
- The pathname must match whole. A path ends in `{/*}?` where deeper pages of the same object exist, and in `{/}?` otherwise, so a trailing slash gives the same result. A path may also end in `/*` right after a fixed path segment, when every page under it is the same object (a share-link prefix).
- `{/*}?` never directly follows a hostname; `/*` is used there.
- A pattern that names a fragment writes `?*` before the `#`, so it accepts any query: `https://chat.zulip.org/?*#narrow/channel/:channel`.
- A regexp group holds one ASCII character class followed by `+` or a fixed count `{N}` and nothing else: `:number([0-9]+)`, `:sha([0-9a-f]+)`, `:id([0-9a-f]{32})`. A negated class (`[^/]`) or an escape inside the class is not used, because only an ASCII class means the same in every regular expression dialect.
- Every type pattern lies inside its service's `patterns`, so a typed result always has its service.
- A pattern whose path is groups only is used only where the service serves nothing else at those paths.

## Matching

Given a URL string:

1. Parse it with the WHATWG URL parser. A string that does not parse, or a URL whose scheme is not `http` or `https`, gives no result.
2. Find the service whose `patterns` match. No URL matches two services. None matches: no result.
3. Try the service's `types` entries in order, and each entry's `patterns` in order. For a pattern that matches, read each `search` entry's query parameter with `URLSearchParams`. If a parameter is missing or empty, go on with the next pattern. The first pattern that passes decides the type. None passes: the result is the service alone.
4. Collect the group values from every URLPattern component, percent-decoded, and the `search` values. A malformed percent escape leaves that value as written. A group name appears in at most one component of a pattern.
5. If the entry has a `label` template, fill it.

Host names compare case-insensitively, and a query or fragment the pattern does not name does not affect the match.

## Result

```
{ service: string, type?: string, label?: string, groups?: Record<string, string> }
```

- `service` is the service `id`.
- `type` is present when an entry matched.
- `label` is present when the matched entry has a template.
- `groups` is present exactly when a type entry matched. It holds every named group value (percent-decoded; a malformed escape keeps the raw value) and the `search` values, and omits numbered wildcard groups.
- A service-only result is exactly `{ service }`.
- No result is the absence of an object, not an empty one.

## Label template

Two forms:

| Form | Inserts |
| --- | --- |
| `{name}` | The group value |
| `{name:N}` | The first N characters of the group value |

Values are inserted percent-decoded, because a label is text for people. A value already in the URL is used as it is; a template does not rewrite it. Every name in a template is a group of each of the entry's patterns or a `search` key.

## Conformance

The examples in `services/*.json` are the conformance suite. For every type entry, each `examples[].url` must give exactly that service and type, and the label in the example, or no label where it lists none. Each service-level `examples[].url` gives the service and no type. Each `nonExamples` URL gives no result. An implementation that reproduces all of them follows this specification.
