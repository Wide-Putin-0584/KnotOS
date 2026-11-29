import { createClient } from '@supabase/supabase-js'
import { pathToFileURL } from 'node:url'

const CATALOG_VENDORS = [
  {
    name: 'Royal Caterers',
    category: 'catering',
    contact_name: 'Vikram Rathore',
    phone: '+91 98290 11001',
    email: 'events@royalcaterers.example',
  },
  {
    name: 'Heritage Foods',
    category: 'catering',
    contact_name: 'Meenakshi Joshi',
    phone: '+91 98290 11002',
    email: 'bookings@heritagefoods.example',
  },
  {
    name: 'Palace Dining',
    category: 'catering',
    contact_name: 'Siddharth Singh',
    phone: '+91 98290 11003',
    email: 'hospitality@palacedining.example',
  },
  {
    name: 'Marigold Decor Studio',
    category: 'decoration',
    contact_name: 'Kavita Agarwal',
    phone: '+91 98290 22001',
    email: 'studio@marigolddecor.example',
  },
  {
    name: 'Jaipur Floral Atelier',
    category: 'decoration',
    contact_name: 'Rohan Sharma',
    phone: '+91 98290 22002',
    email: 'atelier@jaipurfloral.example',
  },
  {
    name: 'LensCraft Udaipur',
    category: 'photography',
    contact_name: 'Arjun Mehta',
    phone: '+91 98290 33001',
    email: 'team@lenscraft.example',
  },
  {
    name: 'BeatRoute DJ & Sound',
    category: 'dj',
    contact_name: 'DJ Kabir',
    phone: '+91 98290 44001',
    email: 'bookings@beatroute.example',
  },
  {
    name: 'Noor Bridal Studio',
    category: 'makeup',
    contact_name: 'Noor Khan',
    phone: '+91 98290 55001',
    email: 'appointments@noorbridal.example',
  },
  {
    name: 'Rajputana Heritage Fleet',
    category: 'transport',
    contact_name: 'Mahendra Shekhawat',
    phone: '+91 98290 66001',
    email: 'dispatch@rajputanafleet.example',
  },
  {
    name: 'Amber Stage & Lighting',
    category: 'lighting',
    contact_name: 'Deepak Verma',
    phone: '+91 98290 77001',
    email: 'ops@amberlighting.example',
  },
]

function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

function istIso(isoDate, hhmm) {
  return new Date(`${isoDate}T${hhmm}:00+05:30`).toISOString()
}

async function ensureVendors(client) {
  const { data: existing, error: listErr } = await client.from('vendors').select('*')
  if (listErr) throw new Error(`list vendors failed: ${listErr.message}`)

  const map = new Map((existing ?? []).map((v) => [`${v.name}::${v.category}`, v]))

  for (const spec of CATALOG_VENDORS) {
    const key = `${spec.name}::${spec.category}`
    if (!map.has(key)) {
      const { data: inserted, error: insErr } = await client
        .from('vendors')
        .insert(spec)
        .select('*')
        .single()
      if (insErr) throw new Error(`insert vendor ${spec.name} failed: ${insErr.message}`)
      map.set(key, inserted)
    }
  }
  return map
}

async function ensureSlot(client, weddingId, slotSpec) {
  const { data: existing, error: listErr } = await client
    .from('vendor_slots')
    .select('*')
    .eq('wedding_id', weddingId)
    .eq('label', slotSpec.label)
    .maybeSingle()
  if (listErr) throw new Error(`lookup slot ${slotSpec.label} failed: ${listErr.message}`)
  if (existing) return existing

  const { data, error } = await client.rpc('create_slot', {
    p_wedding_id: weddingId,
    p_input: slotSpec,
  })
  if (error) throw new Error(`create_slot ${slotSpec.label} failed: ${error.message}`)
  return data
}

async function ensureQuoteAndOptionalAward(client, weddingId, slot, vendorId, quoteInput, awardIt) {
  const { data: existingAward, error: awErr } = await client
    .from('awards')
    .select('*')
    .eq('wedding_id', weddingId)
    .eq('slot_id', slot.id)
    .maybeSingle()
  if (awErr) throw new Error(`lookup award for ${slot.label} failed: ${awErr.message}`)
  if (existingAward) {
    return { award: existingAward, quoteId: existingAward.quote_id }
  }

  const { data: savedQuote, error: qErr } = await client.rpc('save_quotation', {
    p_wedding_id: weddingId,
    p_slot_id: slot.id,
    p_input: { ...quoteInput, vendor_id: vendorId },
  })
  if (qErr) throw new Error(`save_quotation (${slot.label}) failed: ${qErr.message}`)

  if (!awardIt) return { award: null, quoteId: savedQuote.id }

  const { data: award, error: selErr } = await client.rpc('select_quotation', {
    p_wedding_id: weddingId,
    p_slot_id: slot.id,
    p_quote_id: savedQuote.id,
  })
  if (selErr) throw new Error(`select_quotation (${slot.label}) failed: ${selErr.message}`)
  return { award, quoteId: savedQuote.id }
}

export async function seedVendors(client, context) {
  const { wedding_id: weddingId, staff_id: staffId, start_date: startDate, end_date: endDate } = context
  const vendorsByKey = await ensureVendors(client)
  const v = (name, category) => {
    const found = vendorsByKey.get(`${name}::${category}`)
    if (!found) throw new Error(`Missing vendor ${name} (${category})`)
    return found
  }

  // 1. Catering slot (400 guests) with 3 received quotes ready for comparison & selection
  const cateringSlot = await ensureSlot(client, weddingId, {
    label: 'Catering',
    category: 'catering',
    guest_count: 400,
  })

  const cateringQuotes = [
    {
      vendor: v('Royal Caterers', 'catering'),
      per_plate_paise: 180000,
      total_paise: 72000000, // Rs 7,20,000
      overtime_hour_paise: 2500000,
      menu: 'Rajasthani Royal Thali, 6 live chaat & kebab counters, artisanal mithai bar.',
      inclusions: '400 plates, 24 uniformed stewards, bone china & brass chafing dishes.',
      exclusions: 'Alcohol service license, overtime beyond 23:30 IST.',
      line_items: [
        { label: 'Food & Live Counters', qty: 400, unit_paise: 150000 },
        { label: 'Service Staff & Crockery', qty: 1, unit_paise: 8000000 },
        { label: 'Kitchen Setup & Logistics', qty: 1, unit_paise: 4000000 },
      ],
    },
    {
      vendor: v('Heritage Foods', 'catering'),
      per_plate_paise: 165000,
      total_paise: 66000000, // Rs 6,60,000
      overtime_hour_paise: 2000000,
      menu: 'Heritage Marwari & North Indian banquet, 5 live stations, plated dessert gallery.',
      inclusions: '400 plates, dedicated kitchen brigade, eco-friendly prep & table service.',
      exclusions: 'Imported beverages, midnight coffee bar past 00:00 IST.',
      line_items: [
        { label: 'Food & Live Counters', qty: 400, unit_paise: 140000 },
        { label: 'Service Staff & Crockery', qty: 1, unit_paise: 6500000 },
        { label: 'Kitchen Setup & Logistics', qty: 1, unit_paise: 3500000 },
      ],
    },
    {
      vendor: v('Palace Dining', 'catering'),
      per_plate_paise: 210000,
      total_paise: 84000000, // Rs 8,40,000
      overtime_hour_paise: 3000000,
      menu: '7-course royal sit-down + 8 specialty global & Mewari live kitchens.',
      inclusions: '400 plates, sommelier & butler team, custom printed menu cards.',
      exclusions: 'Bar glassware breakage, generator backup for cold rooms.',
      line_items: [
        { label: 'Food & Live Counters', qty: 400, unit_paise: 175000 },
        { label: 'Service Staff & Crockery', qty: 1, unit_paise: 9000000 },
        { label: 'Kitchen Setup & Logistics', qty: 1, unit_paise: 5000000 },
      ],
    },
  ]

  for (const spec of cateringQuotes) {
    await ensureQuoteAndOptionalAward(
      client,
      weddingId,
      cateringSlot,
      spec.vendor.id,
      {
        status: 'received',
        total_paise: spec.total_paise,
        per_plate_paise: spec.per_plate_paise,
        overtime_hour_paise: spec.overtime_hour_paise,
        menu: spec.menu,
        inclusions: spec.inclusions,
        exclusions: spec.exclusions,
        line_items: spec.line_items,
      },
      false,
    )
  }

  // 2. Operational awarded slots for Live Operations + Late DJ scenario
  const decorSlot = await ensureSlot(client, weddingId, {
    label: 'Decoration & Florals',
    category: 'decoration',
    guest_count: 400,
  })
  const { award: decorAward } = await ensureQuoteAndOptionalAward(
    client,
    weddingId,
    decorSlot,
    v('Marigold Decor Studio', 'decoration').id,
    {
      status: 'received',
      total_paise: 45000000,
      overtime_hour_paise: 1500000,
      menu: 'Mandap canopy, marigold & mogra floral arches, Mehendi lounge seating.',
      inclusions: 'Full rigging crew, fresh flowers for all 3 days, teardown.',
      exclusions: 'Custom neon signage.',
      line_items: [
        { label: 'Mandap & Floral Structures', qty: 1, unit_paise: 32000000 },
        { label: 'Lounge Furniture & Props', qty: 1, unit_paise: 13000000 },
      ],
    },
    true,
  )

  const photoSlot = await ensureSlot(client, weddingId, {
    label: 'Photography & Cinema',
    category: 'photography',
  })
  const { award: photoAward } = await ensureQuoteAndOptionalAward(
    client,
    weddingId,
    photoSlot,
    v('LensCraft Udaipur', 'photography').id,
    {
      status: 'received',
      total_paise: 32000000,
      overtime_hour_paise: 1200000,
      menu: '4 candid/traditional photographers + 2 cinema drone operators across 3 days.',
      inclusions: 'Same-day edit reel, 2 archival albums, cloud gallery.',
      exclusions: 'Outstation crew flight tickets.',
      line_items: [{ label: '3-Day Photo & Cinema Crew', qty: 1, unit_paise: 32000000 }],
    },
    true,
  )

  const djSlot = await ensureSlot(client, weddingId, {
    label: 'DJ & Entertainment',
    category: 'dj',
  })
  const { award: djAward } = await ensureQuoteAndOptionalAward(
    client,
    weddingId,
    djSlot,
    v('BeatRoute DJ & Sound', 'dj').id,
    {
      status: 'received',
      total_paise: 18000000,
      overtime_hour_paise: 1800000,
      menu: 'Sangeet & Reception DJ console, line-array PA, wireless mic rack.',
      inclusions: 'Console, 12kW line array, technician team.',
      exclusions: 'Silent disco headphones.',
      line_items: [{ label: 'DJ Console & Line Array Audio', qty: 1, unit_paise: 18000000 }],
    },
    true,
  )

  const transportSlot = await ensureSlot(client, weddingId, {
    label: 'Transport & Logistics',
    category: 'transport',
  })
  const { award: transportAward } = await ensureQuoteAndOptionalAward(
    client,
    weddingId,
    transportSlot,
    v('Rajputana Heritage Fleet', 'transport').id,
    {
      status: 'received',
      total_paise: 15000000,
      overtime_hour_paise: 800000,
      menu: 'Vintage Baraat car, 8 airport shuttles, 4 VIP sedans.',
      inclusions: 'Chauffeurs, fuel, floral car ribbon.',
      exclusions: 'Toll charges outside city limits.',
      line_items: [{ label: 'Fleet & Vintage Baraat Car', qty: 1, unit_paise: 15000000 }],
    },
    true,
  )

  // Additional open slots so Planners can test adding more quotes
  await ensureSlot(client, weddingId, { label: 'Makeup & Styling', category: 'makeup' })

  // 3. Expected arrival times & check-ins (Late DJ + On-time Decor + Arrived-late Transport + Expected Photo)
  const now = Date.now()
  const plus2h = new Date(now + 2 * 3600 * 1000).toISOString()
  const plus3h = new Date(now + 3 * 3600 * 1000).toISOString()
  const minus35m = new Date(now - 35 * 60 * 1000).toISOString()
  const minus45m = new Date(now - 45 * 60 * 1000).toISOString()

  if (!decorAward.expected_arrival_at) {
    await client
      .from('awards')
      .update({ expected_arrival_at: plus2h })
      .eq('wedding_id', weddingId)
      .eq('id', decorAward.id)
  }
  await client.rpc('check_in_vendor', { p_wedding_id: weddingId, p_award_id: decorAward.id })

  if (!photoAward.expected_arrival_at) {
    await client
      .from('awards')
      .update({ expected_arrival_at: plus3h })
      .eq('wedding_id', weddingId)
      .eq('id', photoAward.id)
  }

  // Late DJ: expected 35m ago, NO check-in!
  if (!djAward.expected_arrival_at) {
    await client
      .from('awards')
      .update({ expected_arrival_at: minus35m })
      .eq('wedding_id', weddingId)
      .eq('id', djAward.id)
  }

  if (!transportAward.expected_arrival_at) {
    await client
      .from('awards')
      .update({ expected_arrival_at: minus45m })
      .eq('wedding_id', weddingId)
      .eq('id', transportAward.id)
  }
  await client.rpc('check_in_vendor', { p_wedding_id: weddingId, p_award_id: transportAward.id })

  // 4. Multi-day wedding timeline (idempotent by title)
  const day1 = startDate
  const day2 = addDays(startDate, 1) <= endDate ? addDays(startDate, 1) : startDate
  const day3 = endDate

  const eventsSpec = [
    {
      title: 'Mandap rigging & floral load-in',
      location: 'Heritage Courtyard',
      scheduled_at: istIso(day1, '10:30'),
      status: 'done',
      actual_at: istIso(day1, '10:25'),
      notes: 'Marigold Decor Studio checked in ahead of schedule.',
    },
    {
      title: 'Mehendi welcome & folk ensemble',
      location: 'Palace Lawn',
      scheduled_at: istIso(day1, '16:00'),
      status: 'done',
      actual_at: istIso(day1, '16:05'),
      notes: 'Guest seating for 220 completed.',
    },
    {
      title: 'Sangeet DJ soundcheck & stage cue',
      location: 'Grand Ballroom',
      scheduled_at: istIso(day2, '15:00'),
      status: 'delayed',
      actual_at: null,
      notes: 'Waiting on BeatRoute DJ console truck.',
    },
    {
      title: 'Sangeet performances & gala dinner',
      location: 'Grand Ballroom',
      scheduled_at: istIso(day2, '19:30'),
      status: 'planned',
      actual_at: null,
      notes: '8 family dance cues + live chaat counters.',
    },
    {
      title: 'Baraat assembly & vintage car entry',
      location: 'Main Palace Gate',
      scheduled_at: istIso(day3, '15:30'),
      status: 'planned',
      actual_at: null,
      notes: 'Coordinate floral garland & dhol team.',
    },
    {
      title: 'Vows & Pheras ceremony',
      location: 'Heritage Courtyard',
      scheduled_at: istIso(day3, '17:30'),
      status: 'planned',
      actual_at: null,
      notes: 'Mandap mic check 30 min prior.',
    },
    {
      title: 'Reception banquet & after-party',
      location: 'Banquet Pavilion',
      scheduled_at: istIso(day3, '20:30'),
      status: 'planned',
      actual_at: null,
      notes: '400-guest dinner service.',
    },
  ]

  const { data: existingEvents, error: evListErr } = await client
    .from('timeline_events')
    .select('title')
    .eq('wedding_id', weddingId)
  if (evListErr) throw new Error(`list timeline failed: ${evListErr.message}`)
  const existingTitles = new Set((existingEvents ?? []).map((e) => e.title))

  for (const ev of eventsSpec) {
    if (!existingTitles.has(ev.title)) {
      const { error: evErr } = await client.from('timeline_events').insert({
        wedding_id: weddingId,
        owner_id: staffId,
        ...ev,
      })
      if (evErr) throw new Error(`insert timeline event "${ev.title}" failed: ${evErr.message}`)
    }
  }

  // 5. Operational incidents (idempotent by title)
  const incidentsSpec = [
    {
      award_id: djAward.id,
      title: 'DJ console truck delayed on NH-48',
      detail: 'BeatRoute DJ & Sound is 35 minutes past expected setup arrival; Sangeet soundcheck pushed back.',
      priority: 'high',
      status: 'in_progress',
      resolved_at: null,
      resolution: null,
    },
    {
      award_id: decorAward.id,
      title: 'Mandap arch wind-bracing reinforcement',
      detail: 'Evening breeze required additional truss weights on courtyard floral arch.',
      priority: 'medium',
      status: 'resolved',
      resolved_at: new Date().toISOString(),
      resolution: 'Added 4 sandbag ballasts and secondary guy wires; inspected by floor lead.',
    },
    {
      award_id: null,
      title: 'Standby generator diesel top-up required',
      detail: 'Venue backup DG set gauge at 35% ahead of Sangeet lighting load.',
      priority: 'critical',
      status: 'open',
      resolved_at: null,
      resolution: null,
    },
  ]

  const { data: existingIncidents, error: incListErr } = await client
    .from('incidents')
    .select('title')
    .eq('wedding_id', weddingId)
  if (incListErr) throw new Error(`list incidents failed: ${incListErr.message}`)
  const existingIncTitles = new Set((existingIncidents ?? []).map((i) => i.title))

  for (const inc of incidentsSpec) {
    if (!existingIncTitles.has(inc.title)) {
      const { error: incErr } = await client.from('incidents').insert({
        wedding_id: weddingId,
        owner_id: staffId,
        ...inc,
      })
      if (incErr) throw new Error(`insert incident "${inc.title}" failed: ${incErr.message}`)
    }
  }

  return {
    wedding_id: weddingId,
    catering_slot_id: cateringSlot.id,
    awarded_slots: [decorSlot.label, photoSlot.label, djSlot.label, transportSlot.label],
    dj_award_id: djAward.id,
  }
}

async function main() {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  const email = process.env.SEED_EMAIL || process.env.DEMO_EMAIL
  const password = process.env.SEED_PASSWORD || process.env.DEMO_PASSWORD

  if (!url || !key) throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY')
  if (!email || !password) throw new Error('Missing SEED_EMAIL/SEED_PASSWORD or DEMO_EMAIL/DEMO_PASSWORD')

  const client = createClient(url, key)
  const { data: authData, error: authErr } = await client.auth.signInWithPassword({ email, password })
  if (authErr || !authData.user) throw new Error(`Auth sign-in failed: ${authErr?.message ?? 'no user'}`)

  const { data: weddings, error: wErr } = await client
    .from('weddings')
    .select('*')
    .eq('status', 'confirmed')
    .order('created_at', { ascending: true })
  if (wErr) throw new Error(`Failed to fetch confirmed weddings: ${wErr.message}`)
  if (!weddings || weddings.length === 0) throw new Error('No confirmed wedding found to seed M2 data.')

  const preferredId = process.env.SEED_WEDDING_ID || '00000000-0000-4000-8000-000000000900'
  const target = weddings.find((w) => w.id === preferredId) ?? weddings[0]

  const summary = await seedVendors(client, {
    wedding_id: target.id,
    staff_id: target.planner_id,
    start_date: target.start_date,
    end_date: target.end_date,
  })

  console.log('M2 seed complete:', JSON.stringify({ couple: target.couple_name, ...summary }, null, 2))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('Seed error:', err.message)
    process.exit(1)
  })
}
