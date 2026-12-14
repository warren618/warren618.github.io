const day = 86400
export async function report(db, days, admin, now = Math.floor(Date.now()/1000)) {
  // All calendar buckets use Singapore time, including the first partial day.
  const start = days ? Math.floor((now+28800)/day)*day-28800-(days-1)*day : 0
  const date = "datetime(ts,'unixepoch','+8 hours')"
  const queries = {
    totals: `SELECT count(*) pv,count(distinct visitor) uv,count(distinct country) countries,
      min(ts) since FROM views WHERE ts>=?`,
    dots: `SELECT lat,lon,country,count(*) n FROM views WHERE ts>=? AND lat IS NOT NULL AND lon IS NOT NULL
      GROUP BY lat,lon,country ORDER BY n DESC LIMIT 3000`,
    countries: 'SELECT country name,count(*) n FROM views WHERE ts>=? AND country IS NOT NULL GROUP BY country ORDER BY n DESC'
  }
  if (!admin && !days) {
    queries.totals = `SELECT coalesce((SELECT n FROM counters WHERE key='pv'),0) pv,
      coalesce((SELECT n FROM counters WHERE key='uv'),0) uv,
      (SELECT n FROM counters WHERE key='since') since,
      (SELECT count(distinct country) FROM locations) countries WHERE ?=0`
    queries.dots = 'SELECT * FROM locations WHERE ?=0 ORDER BY n DESC LIMIT 3000'
    queries.countries = 'SELECT country name,sum(n) n FROM locations WHERE ?=0 GROUP BY country ORDER BY n DESC'
  }
  if (admin) {
    Object.assign(queries,{
      live: `SELECT count(distinct case when ts>=${now-300} then visitor end) active,round(avg(seconds)) duration,round(avg(depth)) depth,
        count(distinct case when exists(select 1 from clicks where view_id=views.id) then visitor end) engaged
        FROM views WHERE ts>=?`,
      recent: `SELECT lat,lon,country,count(*) n FROM views WHERE ts>=? AND ts>=${now-300} AND lat IS NOT NULL AND lon IS NOT NULL GROUP BY lat,lon,country`,
      trend: `SELECT date(${date}) date,count(*) pv,count(distinct visitor) uv FROM views WHERE ts>=? GROUP BY 1 ORDER BY 1`,
      heat: `SELECT strftime('%w',${date}) weekday,strftime('%H',${date}) hour,count(*) n FROM views WHERE ts>=? GROUP BY 1,2`,
      targets: 'SELECT target name,count(*) n,count(distinct visitor) uv FROM clicks JOIN views ON id=view_id WHERE views.ts>=? GROUP BY 1 ORDER BY n DESC',
      placements: "SELECT section||' · '||target name,count(*) n FROM clicks JOIN views ON id=view_id WHERE views.ts>=? GROUP BY 1 ORDER BY n DESC LIMIT 100",
      channels: `SELECT source,medium,campaign,count(distinct id) pv,count(distinct visitor) uv,
        count(distinct case when target is not null then visitor end) engaged,
        count(target) clicks,sum(case when target='CV · PDF' then 1 else 0 end) cv
        FROM views LEFT JOIN clicks ON id=view_id WHERE views.ts>=? GROUP BY 1,2,3 ORDER BY pv DESC LIMIT 200`,
      attribution: "SELECT source||' · '||coalesce(nullif(campaign,''),'—')||' → '||target name,count(*) n FROM clicks JOIN views ON id=view_id WHERE views.ts>=? GROUP BY 1 ORDER BY n DESC LIMIT 100"
    })
    for (const col of ['city','region','ref','source','medium','campaign','content','term','device','browser','os']) {
      queries[col] = `SELECT ${col} name,count(*) n FROM views WHERE ts>=? AND ${col}<>'' GROUP BY 1 ORDER BY n DESC LIMIT 100`
    }
  }
  const results = await db.batch(Object.values(queries).map(sql=>db.prepare(sql).bind(start)))
  return Object.fromEntries(Object.keys(queries).map((k,i)=>[k,results[i].results]))
}
