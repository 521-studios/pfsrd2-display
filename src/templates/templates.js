// Template helpers: the pfsrd2 template-application machinery, extracted from
// the harness so consumers (encounter-builder-web) apply templates through the
// library instead of reimplementing multipart parsing + patch merging.
//
// Fetch is CONSUMER-owned (like CreatureSearch/ItemSearch): listTemplates takes
// a `get`, applyTemplate takes a `post`. The library never builds URLs with auth
// or signs bodies — encounter-builder-web's client already adds X-Access-Token
// and the CloudFront-OAC `x-amz-content-sha256` header; the harness adds its own.

// parseMultipartResponse parses POST /templates/apply's multipart body into its
// two JSON parts. Exported because the selections flow posts to the same endpoint
// and needs to parse the same shape.
export async function parseMultipartResponse(response) {
  const text = await response.text()
  const boundary = text.split('\n')[0].trim()
  const parts = text.split(boundary)
  let patches = null
  let creature = null
  for (const part of parts) {
    if (part.includes('name="patches"')) {
      patches = JSON.parse(part.substring(part.indexOf('{'), part.lastIndexOf('}') + 1))
    } else if (part.includes('name="creature"')) {
      creature = JSON.parse(part.substring(part.indexOf('{'), part.lastIndexOf('}') + 1))
    }
  }
  return { patches, creature }
}

// mergePatches flattens the applied_patches of a template stack into the single
// array CreatureStatBlock's `patches` prop expects, tagging each group with its
// source template's name so stacked changes stay attributable. Returns null when
// nothing changed (the prop's "no highlighting" sentinel).
export function mergePatches(stack) {
  if (!stack || stack.length === 0) return null
  const groups = []
  for (const entry of stack) {
    if (entry.patches && entry.patches.applied_patches) {
      groups.push(
        ...entry.patches.applied_patches.map((g) => ({
          ...g,
          template_name: entry.template.name,
        })),
      )
    }
  }
  return groups.length > 0 ? groups : null
}

// listTemplates paginates what can be applied to a creature of an edition: monster
// templates, plus the few monster families that change a creature (0kbv; rows with
// type 'monster_families'). The server-side applicable_to filter handles same-edition
// entries + cross-type equivalents. `get(path) => Promise<json>` is consumer-supplied.
export async function listTemplates({ get, edition, pageSize = 20 }) {
  const editionFilter = edition ? `&applicable_to=${encodeURIComponent(edition)}` : ''
  let offset = 0
  let all = []
  // Terminate on a short page (the source is exhausted — a finite dataset always
  // yields one, so this alone prevents an infinite loop) OR once a reported total
  // is reached. When `total` is absent we rely solely on the short-page signal;
  // treating a missing total as "done" would truncate after the first full page.
  for (;;) {
    const data = await get(`/search?type=monster_templates&type=monster_families&applies_as_template=true&limit=${pageSize}&offset=${offset}${editionFilter}`)
    const results = (data && data.results) || []
    all = all.concat(results)
    const totalReached = data && Number.isFinite(data.total) && all.length >= data.total
    if (results.length < pageSize || totalReached) break
    offset += pageSize
  }
  // An API that doesn't know applies_as_template returns every family. Dropped only now,
  // since the paging checks above count rows as the API sent them.
  all = all.filter((t) => t.type !== 'monster_families' || t.attrs?.applies_as_template)
  return all.sort((a, b) => a.name.localeCompare(b.name))
}

// applyTemplate applies one template to a creature and returns the resolved
// { patches, creature }. `post(bodyString) => Promise<Response>` is consumer-
// supplied (it adds Content-Type + any auth/OAC headers). `selections` is
// optional — omitted for elite/weak and no-selection templates. `templateGameId`
// takes the template's entryKey (an entry id, or a game_id).
export async function applyTemplate({ post, get, creature, templateGameId, selections }) {
  const body =
    selections && selections.length > 0
      ? JSON.stringify({ creature, template_game_id: templateGameId, selections })
      : JSON.stringify({ creature, template_game_id: templateGameId })
  // Apply the template (→ patches + modified creature) and, when a `get` is
  // supplied, fetch the template's OWN full entry in parallel. Returning it as
  // `templateData` means the caller has everything the applied-template section
  // needs (via appliedTemplates(stack) → CreatureStatBlock) without a second,
  // hand-rolled fetch+assemble step in every consumer. `get` optional / null on
  // failure keeps back-compat and degrades gracefully (section simply omitted).
  const [res, templateData] = await Promise.all([
    post(body),
    get
      ? Promise.resolve(get(`/entries/${templateGameId}/full`))
          .then((d) => (d && d.entry ? d.entry : d))
          .catch(() => null)
      : Promise.resolve(null),
  ])
  if (!res.ok) throw new Error(`Template apply failed: ${res.status}`)
  const { patches, creature: applied } = await parseMultipartResponse(res)
  return { patches, creature: applied, templateData }
}

// appliedTemplates collects each stack entry's applied-template full entry
// (`templateData`, as returned by applyTemplate) into the array that
// CreatureStatBlock's `appliedTemplates` prop renders as per-template sections.
// Symmetric with mergePatches(stack): the consumer passes both and owns no
// gathering logic. Returns null when there are none (the prop's "no section"
// sentinel).
export function appliedTemplates(stack) {
  if (!stack || stack.length === 0) return null
  const templates = stack.map((entry) => entry && entry.templateData).filter(Boolean)
  return templates.length > 0 ? templates : null
}
