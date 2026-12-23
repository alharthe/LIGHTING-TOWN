const {
  Client, GatewayIntentBits, ChannelType, SlashCommandBuilder, REST, Routes,
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, RoleSelectMenuBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits
} = require("discord.js");
const fs = require("node:fs");

const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID || null;
const SUPABASE_URL = (process.env.SUPABASE_URL || "").trim().replace(/^[`"\x27]+|[`"\x27]+$/g, "").replace(/\/$/, "");
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
let STATE_GUILD_ID = GUILD_ID;
let cloudSaveQueue = Promise.resolve();
if (!TOKEN) throw new Error("Missing DISCORD_TOKEN.");

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages] });
const DB_FILE = "./database.json";
const DEFAULT_LAWS = [
  { name: "التعريفات العامة", description: "التعريفات والمصطلحات المعتمدة في NIGHT CITY RP.", laws: [
    "VDM: استخدام المركبة لصدم أو دهس الآخرين دون مبرر تمثيلي.",
    "RDM: الاعتداء أو إطلاق النار على الآخرين دون سبب أو سيناريو تمثيلي.",
    "LAR: الخوف على الحياة والتصرف بما يحافظ على سلامة الشخصية عند التهديد.",
    "حاجز السمع: عدم استخدام معلومات لا تستطيع الشخصية سماعها أو معرفتها داخل العالم التمثيلي.",
    "القانون الذهبي: عدم رد الخطأ بالخطأ.",
    "Roleplay: تقمص الشخصية والتصرف وفق خلفيتها والظروف المحيطة بها.",
    "Metagaming: استخدام معلومات حصل عليها اللاعب خارج التمثيل داخل الشخصية.",
    "Powergaming: فرض أفعال أو نتائج غير عادلة على شخصيات الآخرين أو تجاوز حدود الواقعية التمثيلية.",
    "التغدير: ضربة على الرأس، وفق المعنى المعتمد في نظام GTA 5 لدى السيرفر."
  ]},
  { name: "قواعد الإجرام", description: "القواعد المنظمة للأعمال الإجرامية.", laws: [
    "يجب أن يكون لكل عمل إجرامي سبب تمثيلي واضح وتسلسل أحداث مفهوم، ويُمنع الاعتداء العشوائي دون سيناريو.",
    "يُمنع استغلال الثغرات أو تكرار الأفعال غير الواقعية لتحقيق مكاسب خارج إطار التمثيل."
  ]},
  { name: "قواعد السرقات", description: "القواعد المنظمة للسرقات.", laws: [
    "تبدأ السرقة بسيناريو تمثيلي واضح، ويجب احترام التفاوض وقرارات الأطراف ضمن قواعد السيرفر.",
    "يُمنع بدء سرقة أو احتجاز لمجرد الاستفزاز أو دون سبب تمثيلي مقبول."
  ]},
  { name: "العسكرية + CIA", description: "الأنظمة العسكرية والاستخباراتية.", laws: [
    "يلتزم أفراد القطاعات العسكرية والاستخباراتية بالتسلسل القيادي والتعليمات المعتمدة داخل السيناريو.",
    "يُمنع استخدام الصلاحيات أو المعلومات الوظيفية خارج حدود الشخصية أو لتحقيق منفعة شخصية."
  ]},
  { name: "المناطق الآمنة", description: "قواعد المناطق الآمنة.", laws: [
    "يُمنع بدء الاعتداءات أو السرقات أو إجبار الآخرين على المشاركة في سيناريو إجرامي داخل المناطق الآمنة.",
    "يجب احترام اللاعبين والممتلكات والمرافق داخل المنطقة الآمنة، وتُستثنى الحالات التي تنص عليها قوانين السيرفر صراحة."
  ]},
  { name: "المراكز الحكومية", description: "قواعد المراكز والجهات الحكومية.", laws: [
    "تُحترم المراكز الحكومية ويُمنع تعطيل خدماتها أو اقتحامها دون سيناريو وموافقة القواعد المنظمة.",
    "يُمنع انتحال صفة موظف حكومي أو استخدام رتبة وظيفية لا يملكها اللاعب."
  ]},
  { name: "المحكمة", description: "الأنظمة القضائية.", laws: [
    "تُعرض الأدلة والدفوع ضمن سياق تمثيلي محترم، ويُمنع تزوير الأدلة أو مقاطعة الجلسة عمداً.",
    "تُنفذ الأحكام الصادرة ضمن صلاحيات المحكمة وقواعد السيرفر، ويحق للأطراف طلب مراجعة وفق النظام المعتمد."
  ]},
  { name: "المستشفى", description: "قواعد المستشفى والخدمات الطبية.", laws: [
    "يلتزم العاملون بالمستشفى بأدوارهم الطبية واحترام خصوصية المرضى وعدم استغلال صلاحيات العلاج.",
    "تُدار حالات العلاج والإنعاش وفق سياق الحالة التمثيلية وتعليمات القطاع الطبي."
  ]},
  { name: "قواعد التفاوض", description: "الأنظمة المنظمة للتفاوض.", laws: [
    "يجب أن يكون التفاوض واضحاً ومحترماً، ويُمنع تغيير الشروط بصورة تعسفية بعد قبولها.",
    "تُمنح الأطراف فرصة معقولة للرد، ويُمنع استخدام معلومات خارج الشخصية للتأثير على التفاوض."
  ]}
];

function loadDatabase() {
  let data = {};
  if (fs.existsSync(DB_FILE)) {
    try { data = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); }
    catch (e) { console.error("Invalid database.json:", e); }
  }
  data.config ||= {};
  data.config.lawsPanel ||= { title: "قوانين NIGHT CITY RP", description: "اختر القسم من القائمة المنسدلة لعرض القوانين كاملة.", color: 0xC9A227, image: "", thumbnail: "" };
  data.members ||= {};
  data.applications ||= {};
  data.tickets ||= {};
  data.complaints ||= {};
  if (!Array.isArray(data.laws) || data.laws.reduce((n, s) => n + (s.laws?.length || 0), 0) === 0) data.laws = DEFAULT_LAWS.map(x => ({ ...x, laws: [...x.laws] }));
  data.sectors ||= {};
  data.military ||= { sectors: {}, members: {} };
  data.military.sectors ||= {};
  data.military.members ||= {};
  for (const name of ["SSF", "SWAT", "MTF", "CIA", "AIR"]) data.military.sectors[name] ||= { ranks: [], managerIds: [] };
  data.nextMemberId ||= 1;
  seedMilitaryDefaults(data);
  return data;
}
function seedMilitaryDefaults(data) {
  data.military ||= { sectors: {}, members: {} };
  data.military.sectors ||= {}; data.military.members ||= {};
  const policeRanks = ["جندي","جندي أول","عريف","وكيل رقيب","رقيب","رقيب أول","رئيس الرقباء","ملازم","ملازم أول","نقيب","رائد","مقدم","عقيد","عميد","اللواء","فريق","فريق أول","إدارة مركز شرطة","نائب رئيس شرطة","رئيس الشرطة","مستشار نائب وزير","نائب وزير","وزير"];
  const ciaRanks = ["AGENT RECRUIT","TRAINEE AGENT","JUNIOR AGENT","SECRET AGENT","DEEP COVER AGENT","UNDERCOVER AGENT","DOUBLE AGENT","CASE OFFICER","INTELLIGENCE AGENT","FIELD AGENT","SENIOR AGENT","SPECIAL AGENT","SENIOR SPECIAL AGENT","CHIEF OF INTELLIGENCE","DEPUTY CHIEF","CHIEF OF OPERATIONS","ASSISTANT DIRECTOR","DEPUTY DIRECTOR ONLY ALEKSAN…","DIRECTOR ONLY AKAI SHOCAI"];
  for (const name of ["SSF","SWAT","MTF","CIA","AIR","POLICE"]) data.military.sectors[name] ||= { ranks: [], managerIds: [] };
  for (const [name, ranks, color] of [["POLICE", policeRanks, 0x3498DB], ["CIA", ciaRanks, 0x111111]]) {
    const sector = data.military.sectors[name];
    sector.ranks ||= []; sector.managerIds ||= [];
    if (!sector.ranks.length) sector.ranks = [...ranks];
    sector.color ||= color;
  }
  data.sectors ||= {};
  const ciaJobs = data.sectors.CIA ||= { jobs: {}, managerIds: [] };
  ciaJobs.jobs ||= {}; ciaJobs.managerIds ||= [];
  const ciaJobName = "وكالة الاستخبارات المركزية";
  const ciaJob = ciaJobs.jobs[ciaJobName] ||= { ranks: [...ciaRanks], managerIds: [] };
  ciaJob.ranks ||= [...ciaRanks]; ciaJob.managerIds ||= [];
  if (!ciaJob.ranks.length) ciaJob.ranks = [...ciaRanks];
  data.ciaFinance ||= {};
  data.ciaFinance[data.config?.guildId || "default"] ||= { balance: 0, ledger: [] };
  data.ciaVehicles ||= {};
  data.ciaLaws ||= [
    "تُحفظ سرية المعلومات والملفات التابعة للقطاع.",
    "يُلتزم بالتسلسل الإداري وعدم استغلال الصلاحيات.",
    "تُسجل المباشرة والخروج بدقة، ويُرفع الغياب وفق الإجراءات المعتمدة."
  ];
}
let db = loadDatabase();
function saveDatabase() {
  fs.writeFileSync(DB_FILE + ".tmp", JSON.stringify(db, null, 2));
  fs.renameSync(DB_FILE + ".tmp", DB_FILE);
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY || !STATE_GUILD_ID) return;
  const endpoint = SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/bot_state?on_conflict=guild_id";
  cloudSaveQueue = cloudSaveQueue.then(async () => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: SUPABASE_SECRET_KEY,
        Authorization: "Bearer " + SUPABASE_SECRET_KEY,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal"
      },
      body: JSON.stringify({ guild_id: STATE_GUILD_ID, state: db, updated_at: new Date().toISOString() })
    });
    if (!response.ok) throw new Error("Supabase save failed: " + response.status + " " + await response.text());
  }).catch(error => console.error("Cloud database save failed:", error.message));
}
async function loadCloudDatabase(guildId) {
  STATE_GUILD_ID = guildId;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    console.warn("Supabase persistence is not configured; using local cache only.");
    return;
  }
  const endpoint = SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/bot_state?guild_id=eq." +
    encodeURIComponent(guildId) + "&select=state";
  const response = await fetch(endpoint, { headers: { apikey: SUPABASE_SECRET_KEY, Authorization: "Bearer " + SUPABASE_SECRET_KEY } });
  if (!response.ok) throw new Error("Supabase load failed: " + response.status + " " + await response.text());
  const rows = await response.json();
  if (rows[0]?.state && typeof rows[0].state === "object") {
    db = { ...db, ...rows[0].state };
    db.config ||= {}; db.members ||= {}; db.applications ||= {}; db.tickets ||= {};
    db.complaints ||= {}; db.sectors ||= {}; seedMilitaryDefaults(db);
    if (!Array.isArray(db.laws) || !db.laws.length) db.laws = DEFAULT_LAWS.map(x => ({ ...x, laws: [...x.laws] }));
    console.log("Persistent NIGHT CITY RP data loaded from Supabase.");
  } else {
    saveDatabase();
    await cloudSaveQueue;
    console.log("Initialized persistent NIGHT CITY RP data in Supabase.");
  }
}
async function supabaseRequest(path, method = "GET", body = null, prefer = null) {
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new Error("Supabase credentials are missing.");
  const headers = { apikey: SUPABASE_SECRET_KEY, Authorization: "Bearer " + SUPABASE_SECRET_KEY };
  if (body !== null) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/" + path, {
    method, headers, ...(body !== null ? { body: JSON.stringify(body) } : {})
  });
  const raw = await response.text();
  if (!response.ok) throw new Error("Supabase request failed (" + response.status + "): " + raw);
  return raw ? JSON.parse(raw) : [];
}
async function ensureBankAccount(guildId, userId) {
  let rows = await supabaseRequest("bank_balances?guild_id=eq." + encodeURIComponent(guildId) +
    "&user_id=eq." + encodeURIComponent(userId) + "&select=guild_id,user_id,balance,account_id");
  if (!rows.length) {
    rows = await supabaseRequest("bank_balances", "POST", { guild_id: guildId, user_id: userId, balance: 0 }, "return=representation");
  }
  return rows[0];
}

const SALARY_GROUPS = [
  { key: "police", label: "الشرطة", kind: "ranked" },
  { key: "interior", label: "وزارة الداخلية", kind: "ranked" },
  { key: "cia", label: "C.I.A", kind: "ranked" },
  { key: "gang1", label: "العصابة الأولى", kind: "gang" },
  { key: "gang2", label: "العصابة الثانية", kind: "gang" },
  { key: "gang3", label: "العصابة الثالثة", kind: "gang" }
];
const SALARY_TOP_AMOUNT = 5000000;
const SALARY_INTERVAL_MS = 24 * 60 * 60 * 1000;
let salarySchedulerBusy = false;

function ensureSalarySystem(guildId) {
  db.salarySystem ||= { budgets: {}, groups: {}, ledger: [], nextRunAt: null, lastCycleKey: null };
  const system = db.salarySystem;
  system.budgets ||= {}; system.groups ||= {}; system.ledger ||= [];
  for (const group of SALARY_GROUPS) {
    system.groups[group.key] ||= { roleIds: [] };
    system.groups[group.key].roleIds ||= [];
    if (!Number.isFinite(Number(system.budgets[group.key]))) system.budgets[group.key] = 0;
  }
  const legacyCIA = db.ciaFinance?.[guildId] || db.ciaFinance?.default;
  if (legacyCIA && !system.ciaBudgetMigrated) {
    system.budgets.cia = Number(legacyCIA.balance || 0);
    if (Array.isArray(legacyCIA.ledger)) system.ledger.push(...legacyCIA.ledger.map(x => ({ ...x, sector: "cia", migrated: true })));
    system.ciaBudgetMigrated = true;
  }
  return system;
}

function salaryPanelPayload(guildId) {
  const system = ensureSalarySystem(guildId);
  const lines = SALARY_GROUPS.map(group => {
    const roles = (system.groups[group.key].roleIds || []).map(id => "<@&" + id + ">").join("، ") || "لم يتم ربط رتب";
    return "**" + group.label + "** — " + roles + "\nالميزانية: **" + Number(system.budgets[group.key] || 0).toLocaleString("en-US") + " ريال**";
  });
  return {
    embeds: [makeEmbed("إعداد نظام الرواتب — NIGHT CITY RP",
      lines.join("\n\n") +
      "\n\n**آلية الرواتب:** كل 24 ساعة. أعلى رتبة في الشرطة والداخلية وC.I.A تبدأ بـ 5,000,000 ريال، وكل رتبة أدنى نصف السابقة. رتب العصابات الثلاث: 5,000,000 ريال لكل رتبة.\n**مهم:** لا يبدأ الصرف إلا للمجموعات التي تم ربط رتبها، ولا تُخصم ميزانية أي مجموعة إذا لم تكفِ رواتبها.",
      0xC9A227)],
    components: [
      new ActionRowBuilder().addComponents(
        button("salary_roles_police", "رتب الشرطة", ButtonStyle.Primary),
        button("salary_roles_interior", "رتب الداخلية", ButtonStyle.Primary),
        button("salary_roles_cia", "رتب C.I.A", ButtonStyle.Secondary)
      ),
      new ActionRowBuilder().addComponents(
        button("salary_roles_gang1", "رتب العصابة 1", ButtonStyle.Secondary),
        button("salary_roles_gang2", "رتب العصابة 2", ButtonStyle.Secondary),
        button("salary_roles_gang3", "رتب العصابة 3", ButtonStyle.Secondary)
      )
    ]
  };
}

async function runSalaryScheduler(guild) {
  if (!guild || salarySchedulerBusy || !SUPABASE_URL || !SUPABASE_SECRET_KEY) return;
  const system = ensureSalarySystem(guild.id);
  const configured = SALARY_GROUPS.filter(group => (system.groups[group.key]?.roleIds || []).length);
  if (configured.length !== SALARY_GROUPS.length) return;
  let dueAt = system.nextRunAt ? Date.parse(system.nextRunAt) : NaN;
  if (!Number.isFinite(dueAt)) {
    system.nextRunAt = new Date(Date.now() + SALARY_INTERVAL_MS).toISOString();
    saveDatabase();
    console.log("Salary cycle scheduled after role configuration.");
    return;
  }
  if (Date.now() < dueAt) return;

  salarySchedulerBusy = true;
  try {
    await guild.members.fetch();
    const payments = [];
    const paidUsers = new Set();
    for (const group of configured) {
      const roles = (system.groups[group.key].roleIds || [])
        .map(id => guild.roles.cache.get(id)).filter(Boolean)
        .sort((a, b) => b.position - a.position);
      if (!roles.length) continue;
      for (const member of guild.members.cache.values()) {
        if (member.user.bot || paidUsers.has(member.id)) continue;
        const rankIndex = roles.findIndex(role => member.roles.cache.has(role.id));
        if (rankIndex < 0) continue;
        const amount = group.kind === "gang"
          ? SALARY_TOP_AMOUNT
          : Math.max(1, Math.floor(SALARY_TOP_AMOUNT / Math.pow(2, rankIndex)));
        payments.push({ sector: group.key, user_id: member.id, amount });
        paidUsers.add(member.id);
      }
    }
    const cycleKey = new Date(dueAt).toISOString();
    const nextRunAt = new Date(Date.now() + SALARY_INTERVAL_MS).toISOString();
    const result = await supabaseRequest("rpc/run_night_city_payroll", "POST", {
      p_guild_id: guild.id, p_cycle_key: cycleKey, p_next_run_at: nextRunAt, p_payments: payments
    });
    await loadCloudDatabase(guild.id);
    ensureSalarySystem(guild.id);
    const summary = result?.result || result || {};
    const channel = db.config?.logsChannelId ? await guild.channels.fetch(db.config.logsChannelId).catch(() => null) : null;
    if (channel) {
      const skipped = Array.isArray(summary.skipped_sectors) && summary.skipped_sectors.length
        ? "\n**لم تصرف لعدم كفاية الميزانية:** " + summary.skipped_sectors.map(x => x.sector).join("، ")
        : "";
      await channel.send({ embeds: [makeEmbed("كشف صرف الرواتب",
        "**المستفيدون:** " + Number(summary.paid_members || 0) +
        "\n**إجمالي المبالغ:** " + Number(summary.paid_total || 0).toLocaleString("en-US") + " ريال" +
        skipped + "\n**موعد الدورة التالية:** " + new Date(nextRunAt).toLocaleString("ar-SA"), 0xC9A227)] }).catch(() => {});
    }
    console.log("Salary payroll cycle completed:", JSON.stringify(summary));
  } catch (error) {
    console.error("Salary payroll failed:", error.message);
  } finally {
    salarySchedulerBusy = false;
  }
}

function isAdmin(i) { return Boolean(i.memberPermissions?.has(PermissionFlagsBits.Administrator)); }
function canManageCIA(i) {
  const military = db.military?.sectors?.CIA?.managerIds || [];
  const sector = db.sectors?.CIA?.managerIds || [];
  return isAdmin(i) || military.includes(i.user.id) || sector.includes(i.user.id);
}
function makeEmbed(title, description, color = 0xC9A227) {
  return new EmbedBuilder().setColor(color).setTitle(title).setDescription(description)
    .setFooter({ text: "NIGHT CITY RP" }).setTimestamp();
}
function button(id, label, style, emoji) {
  const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
  if (emoji) b.setEmoji(emoji);
  return b;
}
function makeModal(id, title, fields) {
  const m = new ModalBuilder().setCustomId(id).setTitle(title);
  m.addComponents(...fields.map(f => new ActionRowBuilder().addComponents(
    new TextInputBuilder().setCustomId(f[0]).setLabel(f[1]).setStyle(f[2] || TextInputStyle.Short).setRequired(true).setMaxLength(f[3] || 500)
  )));
  return m;
}
async function getRole(guild, name, color) {
  let r = guild.roles.cache.find(x => x.name === name);
  if (!r) r = await guild.roles.create({ name, color, reason: "NIGHT CITY RP setup" });
  else if (r.editable && color && r.color !== color) await r.setColor(color).catch(() => null);
  return r;
}
async function getCategory(guild, name, overwrites) {
  let c = guild.channels.cache.find(x => x.type === ChannelType.GuildCategory && x.name === name);
  if (!c) c = await guild.channels.create({ name, type: ChannelType.GuildCategory, permissionOverwrites: overwrites });
  else await c.permissionOverwrites.set(overwrites);
  return c;
}
async function getTextChannel(guild, name, parent, overwrites) {
  let c = guild.channels.cache.find(x => x.type === ChannelType.GuildText && x.name === name);
  if (!c) c = await guild.channels.create({ name, type: ChannelType.GuildText, parent: parent.id, permissionOverwrites: overwrites });
  else {
    if (c.parentId !== parent.id) await c.setParent(parent.id, { lockPermissions: false });
    await c.permissionOverwrites.set(overwrites);
  }
  return c;
}
async function setupServer(guild) {
  await guild.roles.fetch();
  const member = await getRole(guild, "أعضاء", 0xC9A227);
  const staff = await getRole(guild, "فريق الدعم", 0x243B5A);
  const admin = await getRole(guild, "إدارة النظام", 0xC0392B);
  const everyone = guild.roles.everyone.id;
  const botId = client.user.id;
  const pub = [
    { id: everyone, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory], deny: [PermissionFlagsBits.SendMessages] },
    { id: botId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] }
  ];
  const chat = [
    { id: everyone, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks] },
    { id: botId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] }
  ];
  const priv = [
    { id: everyone, deny: [PermissionFlagsBits.ViewChannel] },
    { id: botId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory] },
    { id: staff.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
    { id: admin.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }
  ];
  const pc = await getCategory(guild, "خدمات الأعضاء", pub);
  const ac = await getCategory(guild, "إدارة NIGHT CITY RP", priv);
  const cc = await getCategory(guild, "الشكاوى الخاصة", priv);
  const tc = await getCategory(guild, "تذاكر الدعم الفني", priv);
  const activation = await getTextChannel(guild, "التفعيل", pc, pub);
  const complaints = await getTextChannel(guild, "الشكاوى", pc, pub);
  const support = await getTextChannel(guild, "الدعم-الفني", pc, pub);
  const review = await getTextChannel(guild, "طلبات-التفعيل", ac, priv);
  const logs = await getTextChannel(guild, "سجل-الإدارة", ac, priv);
  const laws = await getTextChannel(guild, "القوانين", pc, pub);
  const applications = await getTextChannel(guild, "طلبات-القطاعات", ac, priv);
  // NIGHT CITY RP: additional public and staff workspaces, created idempotently.
  const city = await getCategory(guild, "المدينة・NIGHT CITY", pub);
  const services = await getCategory(guild, "الخدمات・NIGHT CITY", pub);
  const sectors = await getCategory(guild, "القطاعات・NIGHT CITY", priv);
  const welcome = await getTextChannel(guild, "الترحيب", city, pub);
  const announcements = await getTextChannel(guild, "الإعلانات", city, pub);
  const general = await getTextChannel(guild, "الدردشة-العامة", city, chat);
  const media = await getTextChannel(guild, "الصور-والفيديوهات", city, chat);
  const jobs = await getTextChannel(guild, "التقديم-للوظائف", services, pub);
  const rules = await getTextChannel(guild, "القوانين-والأنظمة", city, pub);
  const suggestions = await getTextChannel(guild, "الاقتراحات", city, chat);
  const news = await getTextChannel(guild, "أخبار-المدينة", city, pub);
  const staffChat = await getTextChannel(guild, "اجتماعات-الإدارة", ac, priv);
  const staffLogs = await getTextChannel(guild, "سجل-العمليات", ac, priv);
  const attendance = await getTextChannel(guild, "الحضور-والانصراف", sectors, priv);
  const sectorMeetings = await getTextChannel(guild, "اجتماعات-القطاعات", sectors, priv);
  const sectorApplications = await getTextChannel(guild, "طلبات-الانضمام", sectors, priv);
  const identities = await getTextChannel(guild, "الهويات", services, pub);
  const bank = await getTextChannel(guild, "البنك", services, pub);
  const sectorNews = await getTextChannel(guild, "إعلانات-القطاعات", sectors, priv);
  const sectorRoster = await getTextChannel(guild, "سجلات-الأفراد", sectors, priv);
  for (const [name, color] of [
    ["مالك المدينة", 0xD4AF37], ["نائب المالك", 0xB8860B],
    ["الإدارة العليا", 0xA93226], ["إدارة المدينة", 0x922B21],
    ["مسؤول القطاعات", 0x34495E], ["فريق الدعم", 0x243B5A],
    ["المواطن", 0xC9A227], ["زائر", 0x7F8C8D]
  ]) await getRole(guild, name, color);
  const defaultSectorRanks = {
    SSF: ["متدرب", "جندي", "جندي أول", "عريف", "رقيب", "رقيب أول", "رئيس الرقباء", "قائد فريق", "نائب قائد القطاع", "قائد القطاع"],
    SWAT: ["متدرب", "جندي", "جندي أول", "عريف", "رقيب", "رقيب أول", "رئيس الرقباء", "قائد وحدة", "نائب قائد القطاع", "قائد القطاع"],
    MTF: ["متدرب", "عضو", "عضو أول", "مشرف ميداني", "رئيس فريق", "نائب قائد القطاع", "قائد القطاع"],
    AIR: ["متدرب طيران", "طيار", "طيار أول", "مدرب طيران", "قائد سرب", "نائب قائد القطاع", "قائد القطاع"]
  };
  for (const [sectorName, ranks] of Object.entries(defaultSectorRanks)) {
    const sector = db.military.sectors[sectorName] ||= { ranks: [], managerIds: [] };
    sector.ranks ||= [];
    sector.managerIds ||= [];
    if (!sector.ranks.length) sector.ranks = [...ranks];
  }
  let recruitRole = null;
  for (const [sectorName, sector] of Object.entries(db.military.sectors)) {
    for (const rank of (sector.ranks || [])) {
      const role = await getRole(guild, rank, sectorName === "CIA" ? 0x111111 : (sector.color || 0x34495E));
      if (sectorName === "CIA" && rank === sector.ranks[0]) recruitRole = role;
    }
  }
  db.sectors ||= {};
  db.sectors.CIA ||= { jobs: {}, managerIds: [] };
  db.sectors.CIA.jobs ||= {};
  db.sectors.CIA.managerIds ||= [];
  const ciaJob = db.sectors.CIA.jobs["وكالة الاستخبارات المركزية"] ||= { ranks: [...ciaRanks], managerIds: [] };
  ciaJob.ranks ||= [...ciaRanks]; ciaJob.managerIds ||= [];
  if (recruitRole && !ciaJob.roleId) ciaJob.roleId = recruitRole.id;
  db.config = { ...db.config, memberRoleId: member.id, staffRoleId: staff.id, adminRoleId: admin.id,
    complaintCategoryId: cc.id, ticketCategoryId: tc.id, activationChannelId: activation.id,
    complaintsChannelId: complaints.id, supportChannelId: support.id, reviewChannelId: review.id,
    applicationsChannelId: applications.id, logsChannelId: logs.id, lawsChannelId: laws.id,
    welcomeChannelId: welcome.id, announcementsChannelId: announcements.id, generalChannelId: general.id,
    mediaChannelId: media.id, jobsChannelId: jobs.id, identitiesChannelId: identities.id,
    bankChannelId: bank.id, sectorNewsChannelId: sectorNews.id, sectorRosterChannelId: sectorRoster.id,
    rulesChannelId: rules.id, suggestionsChannelId: suggestions.id, newsChannelId: news.id,
    staffChatChannelId: staffChat.id, staffLogsChannelId: staffLogs.id,
    attendanceChannelId: attendance.id, sectorMeetingsChannelId: sectorMeetings.id,
    sectorApplicationsChannelId: sectorApplications.id };
  saveDatabase();
  const announcementChannel = await guild.channels.fetch(announcements.id).catch(() => null);
  if (announcementChannel) {
    const recent = await announcementChannel.messages.fetch({ limit: 25 }).catch(() => null);
    const alreadyPosted = recent?.some(message => message.author.id === client.user.id &&
      message.embeds.some(embed => embed.title === "👑 WELCOME BACK TO NIGHT CITY RP"));
    if (!alreadyPosted) {
      await announcementChannel.send({ embeds: [makeEmbed(
        "👑 WELCOME BACK TO NIGHT CITY RP",
        "رجعنا لكم من جديد!\n\nمدينة NIGHT CITY RP تفتح أبوابها من جديد. جهّز هويتك، تعرّف على الأنظمة، وابدأ قصتك من جديد.\n\n**NIGHT CITY RP — YOUR CITY, YOUR STORY.**",
        0xD4AF37
      )] });
    }
  }
  return "تم إعداد أقسام وقنوات ورتب NIGHT CITY RP ونشر إعلان العودة.";
}
async function grantApplicationReviewAccess(guild, userId) {
  const channel = db.config?.applicationsChannelId
    ? await guild.channels.fetch(db.config.applicationsChannelId).catch(() => null) : null;
  if (channel) await channel.permissionOverwrites.edit(userId, {
    ViewChannel: true, SendMessages: false, ReadMessageHistory: true
  });
}
async function publishPendingApplications(guild) {
  const channel = db.config?.applicationsChannelId
    ? await guild.channels.fetch(db.config.applicationsChannelId).catch(() => null) : null;
  if (!channel) return 0;
  let postedCount = 0;
  db.applications ||= {};
  for (const application of Object.values(db.applications)) {
    if (application.guildId !== guild.id || application.status !== "pending" || application.reviewMessageId) continue;
    const row = new ActionRowBuilder().addComponents(
      button("jobapp_accept_" + application.id, "قبول الطلب", ButtonStyle.Success, "✅"),
      button("jobapp_reject_" + application.id, "رفض الطلب", ButtonStyle.Danger, "✖️")
    );
    const posted = await channel.send({
      embeds: [makeEmbed("طلب توظيف جديد | " + application.id,
        "**المتقدم:** <@" + application.userId + ">\n**القطاع:** " + application.sector + "\n**الوظيفة:** " + application.job + "\n**النبذة:**\n" + (application.note || "لم يضف ملاحظة"))],
      components: [row]
    });
    application.reviewChannelId = channel.id;
    application.reviewMessageId = posted.id;
    postedCount++;
  }
  if (postedCount) saveDatabase();
  return postedCount;
}
async function sendPanels(guild) {
  const a = await guild.channels.fetch(db.config.activationChannelId).catch(() => null);
  const c = await guild.channels.fetch(db.config.complaintsChannelId).catch(() => null);
  const t = await guild.channels.fetch(db.config.supportChannelId).catch(() => null);
  if (!a || !c || !t) throw new Error("حدد قنوات التفعيل والشكاوى والدعم أولًا باستخدام /set-channel.");
  const hasPanel = async (channel, title) => {
    const messages = await channel.messages.fetch({ limit: 25 }).catch(() => null);
    return Boolean(messages?.some(message => message.author.id === client.user.id && message.embeds.some(embed => embed.title === title)));
  };
  if (!(await hasPanel(a, "NIGHT CITY RP | التفعيل")))
    await a.send({ embeds: [makeEmbed("NIGHT CITY RP | التفعيل", "اضغط الزر لتقديم طلب التفعيل.")], components: [new ActionRowBuilder().addComponents(button("activation_open", "طلب تفعيل", ButtonStyle.Success, "✅"))] });
  if (!(await hasPanel(c, "NIGHT CITY RP | الشكاوى")))
    await c.send({ embeds: [makeEmbed("NIGHT CITY RP | الشكاوى", "اضغط الزر لفتح قناة شكوى خاصة.", 0xC0392B)], components: [new ActionRowBuilder().addComponents(button("complaint_open", "تقديم شكوى", ButtonStyle.Danger, "📩"))] });
  if (!(await hasPanel(t, "NIGHT CITY RP | الدعم الفني")))
    await t.send({ embeds: [makeEmbed("NIGHT CITY RP | الدعم الفني", "اضغط الزر لفتح تذكرة دعم خاصة.", 0x243B5A)], components: [new ActionRowBuilder().addComponents(button("ticket_open", "فتح تذكرة", ButtonStyle.Primary, "🎫"))] });
}
function lawsPanel() {
  return {
    embeds: [makeEmbed("╭・⚙️・إدارة قوانين NIGHT CITY RP・╮", "من هنا تتحكم بكامل لوحة القوانين: تصميمها، إضافة الأقسام والقوانين، حذفها، ومعاينة شكلها قبل النشر.")],
    components: [
      new ActionRowBuilder().addComponents(
        button("laws_publish", "نشر لوحة القوانين", ButtonStyle.Success, "📜"),
        button("laws_design", "تخصيص التصميم", ButtonStyle.Primary, "🎨"),
        button("laws_preview", "معاينة اللوحة", ButtonStyle.Secondary, "👁️")
      ),
      new ActionRowBuilder().addComponents(
        button("laws_add", "إضافة قانون", ButtonStyle.Primary, "➕"),
        button("laws_delete", "حذف قانون", ButtonStyle.Danger, "🗑️"),
        button("laws_list", "عرض الأقسام", ButtonStyle.Secondary, "📚")
      )
    ]
  };
}
function lawSelectRow() {
  const options = db.laws.slice(0, 25).map((section, index) => ({
    label: String(section.name || ("قسم " + (index + 1))).slice(0, 100),
    value: String(index),
    description: String(section.description || "عرض قوانين هذا القسم").slice(0, 100)
  }));
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId("laws_section_select")
      .setPlaceholder("اختر قسم القوانين").addOptions(options)
  );
}
function lawsPublicPayload() {
  const cfg = db.config.lawsPanel || {};
  const embed = new EmbedBuilder().setColor(Number(cfg.color) || 0xC9A227)
    .setTitle(cfg.title || "قوانين NIGHT CITY RP")
    .setDescription(cfg.description || "اختر القسم من القائمة المنسدلة لعرض القوانين كاملة.")
    .setFooter({ text: "NIGHT CITY RP | RULES" }).setTimestamp();
  if (cfg.image) embed.setImage(cfg.image);
  if (cfg.thumbnail) embed.setThumbnail(cfg.thumbnail);
  return { embeds: [embed], components: [lawSelectRow()] };
}
function lawEmbed(section) {
  const cfg = db.config.lawsPanel || {};
  const body = section.laws.length ? section.laws.map((x, i) => "**" + (i + 1) + ".** " + x).join("\n\n") : "لا توجد قوانين مضافة لهذا القسم حاليًا.";
  const embed = new EmbedBuilder().setColor(Number(cfg.color) || 0xC9A227)
    .setTitle("📜 " + section.name)
    .setDescription((section.description || "") + "\n\n━━━━━━━━━━━━━━━━\n\n" + body)
    .setFooter({ text: "NIGHT CITY RP | RULES" }).setTimestamp();
  if (cfg.image) embed.setImage(cfg.image);
  if (cfg.thumbnail) embed.setThumbnail(cfg.thumbnail);
  return embed;
}
async function publishLaws(guild) {
  const channel = await guild.channels.fetch(db.config.lawsChannelId).catch(() => null);
  if (!channel) throw new Error("حدد قناة القوانين أولًا باستخدام /set-channel.");
  await channel.send(lawsPublicPayload());
}
async function createCase(i, type, subject, details) {
  const categoryId = type === "ticket" ? db.config.ticketCategoryId : db.config.complaintCategoryId;
  if (!categoryId) throw new Error("نفّذ /setup أولاً.");
  const store = type === "ticket" ? db.tickets : db.complaints;
  const old = Object.values(store).find(x => x.userId === i.user.id && x.status === "open");
  if (old) return await i.guild.channels.fetch(old.channelId).catch(() => null);
  const category = categoryId ? await i.guild.channels.fetch(categoryId).catch(() => null) : null;
  const channel = await i.guild.channels.create({
    name: (type === "ticket" ? "دعم-" : "شكوى-") + i.user.id.slice(-6),
    type: ChannelType.GuildText, ...(category ? { parent: category.id } : {}),
    permissionOverwrites: [
      { id: i.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: i.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
      { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] },
      { id: db.config.staffRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      { id: db.config.adminRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }
    ]
  });
  store[channel.id] = { userId: i.user.id, channelId: channel.id, subject, details, status: "open", createdAt: new Date().toISOString() };
  saveDatabase();
  const row = new ActionRowBuilder().addComponents(
    button("case_claim_" + type + "_" + channel.id, "استلام التذكرة", ButtonStyle.Success, "🙋"),
    button("case_transfer_" + type + "_" + channel.id, "تحويل التذكرة", ButtonStyle.Primary, "🔁"),
    button("case_close_" + type + "_" + channel.id, "إغلاق الحالة", ButtonStyle.Danger, "🔒")
  );
  await channel.send({ content: "<@" + i.user.id + "> <@&" + db.config.staffRoleId + ">",
    embeds: [makeEmbed(type === "ticket" ? "تذكرة دعم فني" : "شكوى جديدة", "**الموضوع:** " + subject + "\n\n**التفاصيل:**\n" + details)],
    components: [row] });
  return channel;
}


function mainControlPanel() {
  return {
    embeds: [makeEmbed("╭・✦・NIGHT CITY RP・✦・╮", "اختر النظام الذي تريد استخدامه من الأزرار أدناه.\n\n🏦 البنك  •  🕵️ C.I.A  •  🎖️ العسكرية  •  🪪 الهويات  •  ✈️ الرحلات", 0xC9A227)],
    components: [
      new ActionRowBuilder().addComponents(
        button("lt_bank", "البنك", ButtonStyle.Primary, "🏦"),
        button("lt_cia", "C.I.A", ButtonStyle.Secondary, "🕵️"),
        button("lt_military", "العسكرية", ButtonStyle.Secondary, "🎖️")
      ),
      new ActionRowBuilder().addComponents(
        button("lt_identity", "الهويات", ButtonStyle.Secondary, "🪪"),
        button("lt_trips", "الرحلات", ButtonStyle.Secondary, "✈️"),
        button("lt_laws", "القوانين", ButtonStyle.Secondary, "📜")
      ),
      new ActionRowBuilder().addComponents(button("nc_full_setup", "تجهيز NIGHT CITY بالكامل", ButtonStyle.Success, "⚡"))
    ]
  };
}
function militaryControlPanel() {
  return {embeds:[makeEmbed("🎖️ النظام العسكري | NIGHT CITY RP","إدارة القطاعات العسكرية ومسؤوليها. اختر القطاع أو أضف قطاعًا جديدًا.",0x243B5A)],components:[new ActionRowBuilder().addComponents(button("lt_cia","قطاع C.I.A",ButtonStyle.Primary,"🕵️"),button("lt_military_sector_list","قائمة القطاعات",ButtonStyle.Secondary,"📋"),button("lt_military_sector_add","إضافة قطاع",ButtonStyle.Success,"➕")),new ActionRowBuilder().addComponents(button("lt_military_manager_set","تعيين مسؤول قطاع",ButtonStyle.Secondary,"👤"),button("lt_home","الرئيسية",ButtonStyle.Secondary,"↩️"))]};
}
function identityControlPanel() {
  return {embeds:[makeEmbed("🪪 نظام الهويات | NIGHT CITY RP","أنشئ هويتك، اعرض هوياتك، أو استخدم جهاز التبصيم حسب صلاحيتك.",0xC9A227)],components:[new ActionRowBuilder().addComponents(button("lt_identity_create","إنشاء هوية",ButtonStyle.Success,"➕"),button("lt_identity_list","هوياتي",ButtonStyle.Primary,"📋"),button("lt_identity_delete","حذف هوية",ButtonStyle.Danger,"🗑️")),new ActionRowBuilder().addComponents(button("lt_identity_fingerprint","جهاز التبصيم",ButtonStyle.Secondary,"🖐️"),button("lt_home","الرئيسية",ButtonStyle.Secondary,"↩️"))]};
}
function tripsControlPanel() {
  return {embeds:[makeEmbed("✈️ نظام الرحلات | NIGHT CITY RP","إدارة الرحلات ومتابعة الرحلة الحالية. بدء الرحلة وتجديدها وإنهاؤها للإدارة.",0xC9A227)],components:[new ActionRowBuilder().addComponents(button("lt_trip_current","الرحلة الحالية",ButtonStyle.Primary,"📋"),button("lt_trip_start","بدء رحلة",ButtonStyle.Success,"✈️"),button("lt_trip_hurricane","تجديد الرحلة",ButtonStyle.Secondary,"🌪️")),new ActionRowBuilder().addComponents(button("lt_trip_end","إنهاء الرحلة",ButtonStyle.Danger,"🛑"),button("lt_home","الرئيسية",ButtonStyle.Secondary,"↩️"))]};
}
function bankControlPanel() {
  return {
    embeds: [makeEmbed("🏦 NIGHT CITY RP BANK", "اختر خدمة البنك. ستظهر نتائج الحساب لك بشكل خاص.", 0xC9A227)],
    components: [
      new ActionRowBuilder().addComponents(
        button("lt_bank_balance", "رصيدي", ButtonStyle.Success, "💰"),
        button("lt_bank_statement", "كشف الحساب", ButtonStyle.Primary, "📄"),
        button("lt_bank_transfer", "تحويل أموال", ButtonStyle.Secondary, "🔁")
      ),
      new ActionRowBuilder().addComponents(button("lt_bank_add", "إضافة رصيد", ButtonStyle.Success, "➕"),button("lt_bank_deduct", "خصم / سحب", ButtonStyle.Danger, "➖")),
      new ActionRowBuilder().addComponents(button("lt_home", "العودة للرئيسية", ButtonStyle.Secondary, "↩️"))
    ]
  };
}
function ciaControlPanel() {
  return {
    embeds: [makeEmbed("╭・🕵️・C.I.A CONTROL・╮", "لوحة قطاع الاستخبارات المركزية\nاختر القسم المطلوب.\n\nتظل جميع أوامر البوت الحالية متاحة؛ هذه اللوحة واجهة إضافية للتنقل.", 0x111111)],
    components: [
      new ActionRowBuilder().addComponents(
        button("lt_cia_people", "شؤون الموظفين", ButtonStyle.Primary, "👥"),
        button("lt_cia_ranks", "الرتب", ButtonStyle.Secondary, "🎖️"),
        button("lt_cia_jobs", "التوظيف", ButtonStyle.Secondary, "📋")
      ),
      new ActionRowBuilder().addComponents(
        button("lt_cia_budget", "الميزانية", ButtonStyle.Secondary, "💰"),
        button("lt_cia_vehicles", "المركبات", ButtonStyle.Secondary, "🚘"),
        button("lt_cia_laws", "قوانين القطاع", ButtonStyle.Secondary, "📜")
      ),
      new ActionRowBuilder().addComponents(button("lt_home", "العودة للرئيسية", ButtonStyle.Secondary, "↩️"))
    ]
  };
}
function ciaSectionPanel(section) {
  const names = {people:"شؤون الموظفين",ranks:"الرتب",jobs:"التوظيف",budget:"ميزانية القطاع",vehicles:"مركبات القطاع",laws:"قوانين القطاع"};
  const rows=[];
  if(section==="people"){
    rows.push(new ActionRowBuilder().addComponents(button("lt_cia_staff_list","كشف الموظفين",ButtonStyle.Primary,"👥"),button("lt_cia_staff_profile","ملفي العسكري",ButtonStyle.Secondary,"🪪")));
    rows.push(new ActionRowBuilder().addComponents(button("lt_cia_staff_hire","تعيين موظف",ButtonStyle.Success,"➕"),button("lt_cia_staff_promote","ترقية موظف",ButtonStyle.Secondary,"🎖️"),button("lt_cia_staff_remove","فصل موظف",ButtonStyle.Danger,"➖")));
    rows.push(new ActionRowBuilder().addComponents(button("lt_cia_duty_in","تسجيل مباشرة",ButtonStyle.Success,"🟢"),button("lt_cia_duty_out","تسجيل خروج",ButtonStyle.Secondary,"🔴")));
  } else if(section==="ranks"){
    rows.push(new ActionRowBuilder().addComponents(button("lt_cia_rank_list","عرض رتب CIA",ButtonStyle.Primary,"📋"),button("lt_cia_rank_add","إضافة رتبة",ButtonStyle.Success,"➕")));
  } else if(section==="jobs"){
    rows.push(new ActionRowBuilder().addComponents(button("lt_cia_job_list","عرض وظائف القطاع",ButtonStyle.Primary,"📋"),button("lt_cia_job_add","إضافة وظيفة",ButtonStyle.Success,"➕")));
    rows.push(new ActionRowBuilder().addComponents(button("lt_cia_job_manager","تعيين مسؤول وظيفة",ButtonStyle.Secondary,"👤")));
  } else if(section==="budget"){
    rows.push(new ActionRowBuilder().addComponents(button("lt_cia_budget_view","عرض الميزانية",ButtonStyle.Primary,"📊"),button("lt_cia_budget_add","إضافة للميزانية",ButtonStyle.Success,"➕"),button("lt_cia_budget_spend","تسجيل مصروف",ButtonStyle.Danger,"➖")));
  } else if(section==="vehicles"){
    rows.push(new ActionRowBuilder().addComponents(button("lt_cia_vehicle_list","سجل المركبات",ButtonStyle.Primary,"🚘"),button("lt_cia_vehicle_add","إضافة مركبة",ButtonStyle.Success,"➕"),button("lt_cia_vehicle_remove","حذف مركبة",ButtonStyle.Danger,"➖")));
  } else if(section==="laws"){
    rows.push(new ActionRowBuilder().addComponents(button("lt_cia_law_list","عرض قوانين القطاع",ButtonStyle.Primary,"📜"),button("lt_cia_law_add","إضافة قانون",ButtonStyle.Success,"➕"),button("lt_cia_law_remove","حذف قانون",ButtonStyle.Danger,"➖")));
  }
  rows.push(new ActionRowBuilder().addComponents(button("lt_cia","رجوع إلى C.I.A",ButtonStyle.Secondary,"↩️"),button("lt_home","الرئيسية",ButtonStyle.Secondary,"🏠")));
  return {embeds:[makeEmbed("C.I.A | "+names[section],"اختر العملية المطلوبة. العمليات الإدارية تخضع لصلاحيات مسؤولي قطاع CIA.",0x111111)],components:rows};
}

const commands = [
  new SlashCommandBuilder().setName("panel").setDescription("فتح لوحة أنظمة NIGHT CITY RP التفاعلية"),
  new SlashCommandBuilder().setName("setup").setDescription("إعداد أنظمة NIGHT CITY RP").setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("panels").setDescription("إرسال لوحات الخدمات").setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("laws").setDescription("لوحة إدارة قوانين NIGHT CITY RP").setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("send-message").setDescription("فتح القائمة الرئيسية لأنظمة NIGHT CITY RP"),
  new SlashCommandBuilder().setName("publish-message").setDescription("إرسال رسالة مخصصة إلى قناة").setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(o => o.setName("channel").setDescription("القناة التي ستُنشر فيها الرسالة").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addStringOption(o => o.setName("title").setDescription("عنوان الرسالة").setRequired(true).setMaxLength(256))
    .addStringOption(o => o.setName("text").setDescription("نص الرسالة").setRequired(true).setMaxLength(4000))
    .addStringOption(o => o.setName("color").setDescription("لون الشريط بصيغة HEX مثل #C9A227"))
    .addStringOption(o => o.setName("image").setDescription("رابط صورة اختياري").setMaxLength(500))
    .addStringOption(o => o.setName("video").setDescription("رابط فيديو اختياري").setMaxLength(500)),
  new SlashCommandBuilder().setName("emoji-create").setDescription("إضافة إيموجي مخصص للسيرفر من صورة").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuildExpressions)
    .addStringOption(o => o.setName("name").setDescription("اسم الإيموجي بالإنجليزية").setRequired(true).setMaxLength(32))
    .addAttachmentOption(o => o.setName("image").setDescription("ملف PNG أو JPG أو GIF").setRequired(true)),
  new SlashCommandBuilder().setName("sticker-create").setDescription("إضافة ملصق مخصص للسيرفر من صورة").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuildExpressions)
    .addStringOption(o => o.setName("name").setDescription("اسم الملصق").setRequired(true).setMaxLength(30))
    .addStringOption(o => o.setName("description").setDescription("وصف الملصق").setRequired(true).setMaxLength(100))
    .addAttachmentOption(o => o.setName("image").setDescription("ملف صورة ملائم لمتطلبات ملصقات Discord").setRequired(true)),
  new SlashCommandBuilder().setName("identity").setDescription("نظام الهويات")
    .addSubcommand(sc => sc.setName("create").setDescription("إنشاء هوية جديدة")
      .addStringOption(o => o.setName("name").setDescription("اسم الشخصية").setRequired(true).setMaxLength(60))
      .addIntegerOption(o => o.setName("age").setDescription("العمر").setRequired(true).setMinValue(1).setMaxValue(120))
      .addStringOption(o => o.setName("city").setDescription("مدينة الميلاد").setRequired(true).setMaxLength(60))
      .addStringOption(o => o.setName("gender").setDescription("الجنس").setRequired(true).addChoices({name:"ذكر",value:"ذكر"},{name:"أنثى",value:"أنثى"})))
    .addSubcommand(sc => sc.setName("list").setDescription("عرض هوياتي"))
    .addSubcommand(sc => sc.setName("delete").setDescription("حذف هوية").addStringOption(o => o.setName("id").setDescription("رقم الهوية").setRequired(true)))
    .addSubcommand(sc => sc.setName("registry").setDescription("سجل هويات عضو").addUserOption(o => o.setName("member").setDescription("العضو").setRequired(true)))
    .addSubcommand(sc => sc.setName("fingerprint").setDescription("البحث بالبصمة").addStringOption(o => o.setName("id").setDescription("رقم الهوية").setRequired(true))),
  new SlashCommandBuilder().setName("money").setDescription("جميع خدمات الأموال والبنك")
    .addSubcommand(sc => sc.setName("balance").setDescription("عرض رصيدك ورقم حسابك"))
    .addSubcommand(sc => sc.setName("statement").setDescription("كشف حسابك وآخر تحديث للرصيد"))
    .addSubcommand(sc => sc.setName("transfer").setDescription("تحويل مبلغ إلى حساب").addStringOption(o => o.setName("account").setDescription("رقم الحساب العام أو منشن العضو").setRequired(true)).addIntegerOption(o => o.setName("amount").setDescription("المبلغ").setRequired(true).setMinValue(1)))
    .addSubcommand(sc => sc.setName("add").setDescription("إضافة رصيد لعضو").addUserOption(o => o.setName("member").setDescription("العضو").setRequired(true)).addIntegerOption(o => o.setName("amount").setDescription("المبلغ").setRequired(true).setMinValue(1)))
    .addSubcommand(sc => sc.setName("deduct").setDescription("خصم رصيد من عضو").addUserOption(o => o.setName("member").setDescription("العضو").setRequired(true)).addIntegerOption(o => o.setName("amount").setDescription("المبلغ").setRequired(true).setMinValue(1)))
    .addSubcommand(sc => sc.setName("manager-role").setDescription("تحديد رتبة إدارة البنك").addRoleOption(o => o.setName("role").setDescription("الرتبة المخولة بإضافة وخصم الأموال").setRequired(true))),
  new SlashCommandBuilder().setName("salary").setDescription("إعداد الرواتب وميزانيات القطاعات والعصابات")
    .addSubcommand(sc => sc.setName("setup").setDescription("فتح إعداد ربط رتب الرواتب"))
    .addSubcommand(sc => sc.setName("budget-add").setDescription("إضافة مبلغ لميزانية قطاع")
      .addStringOption(o => o.setName("sector").setDescription("القطاع أو العصابة").setRequired(true).addChoices(
        {name:"الشرطة",value:"police"},{name:"وزارة الداخلية",value:"interior"},{name:"C.I.A",value:"cia"},
        {name:"العصابة الأولى",value:"gang1"},{name:"العصابة الثانية",value:"gang2"},{name:"العصابة الثالثة",value:"gang3"}))
      .addIntegerOption(o => o.setName("amount").setDescription("المبلغ بالريال").setRequired(true).setMinValue(1))
      .addStringOption(o => o.setName("reason").setDescription("سبب الإضافة").setRequired(true).setMaxLength(300)))
    .addSubcommand(sc => sc.setName("budget-deduct").setDescription("خصم مبلغ من ميزانية قطاع")
      .addStringOption(o => o.setName("sector").setDescription("القطاع أو العصابة").setRequired(true).addChoices(
        {name:"الشرطة",value:"police"},{name:"وزارة الداخلية",value:"interior"},{name:"C.I.A",value:"cia"},
        {name:"العصابة الأولى",value:"gang1"},{name:"العصابة الثانية",value:"gang2"},{name:"العصابة الثالثة",value:"gang3"}))
      .addIntegerOption(o => o.setName("amount").setDescription("المبلغ بالريال").setRequired(true).setMinValue(1))
      .addStringOption(o => o.setName("reason").setDescription("سبب الخصم").setRequired(true).setMaxLength(300)))
    .addSubcommand(sc => sc.setName("status").setDescription("عرض الميزانيات والرتب وموعد الرواتب")),

  new SlashCommandBuilder().setName("set-channel").setDescription("تحديد قناة أو فئة لكل نظام").setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName("system").setDescription("النظام الذي تريد ربطه").setRequired(true).addChoices(
      { name: "لوحة التفعيل", value: "activation" }, { name: "مراجعة طلبات التفعيل", value: "review" },
      { name: "الشكاوى", value: "complaints" }, { name: "الدعم والتذاكر", value: "support" },
      { name: "فئة التذاكر", value: "ticketCategory" }, { name: "فئة الشكاوى", value: "complaintCategory" },
      { name: "سجل الإدارة", value: "logs" }, { name: "القوانين", value: "laws" }
    ))
    .addChannelOption(o => o.setName("channel").setDescription("اختر القناة أو الفئة الموجودة").addChannelTypes(ChannelType.GuildText, ChannelType.GuildCategory).setRequired(true)),
  new SlashCommandBuilder().setName("activate").setDescription("تفعيل عضو ومنحه الرتبة").setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(o => o.setName("member").setDescription("العضو المراد تفعيله").setRequired(true))
    .addRoleOption(o => o.setName("role").setDescription("الرتبة التي ستُمنح للعضو").setRequired(true)),
  new SlashCommandBuilder().setName("military").setDescription("إدارة العساكر والقطاعات والرتب")
    .addSubcommand(sc => sc.setName("login").setDescription("عرض رتبتك ويونتك العسكرية"))
    .addSubcommand(sc => sc.setName("sector-add").setDescription("إضافة قطاع عسكري").addStringOption(o => o.setName("name").setDescription("اسم القطاع").setRequired(true)))
    .addSubcommand(sc => sc.setName("rank-add").setDescription("إضافة رتبة لقطاع").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("rank").setDescription("اسم الرتبة").setRequired(true)))
    .addSubcommand(sc => sc.setName("manager-set").setDescription("تعيين مسؤول قطاع عسكري").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addUserOption(o => o.setName("member").setDescription("المسؤول").setRequired(true)))
    .addSubcommand(sc => sc.setName("hire").setDescription("توظيف عسكري").addUserOption(o => o.setName("member").setDescription("العسكري").setRequired(true)).addStringOption(o => o.setName("sector").setDescription("القطاع").setRequired(true)).addStringOption(o => o.setName("rank").setDescription("الرتبة").setRequired(true)).addStringOption(o => o.setName("unit").setDescription("اليونت")).addStringOption(o => o.setName("identity").setDescription("رقم الهوية العسكرية")))
    .addSubcommand(sc => sc.setName("promote").setDescription("ترقية عسكري").addUserOption(o => o.setName("member").setDescription("العسكري").setRequired(true)).addStringOption(o => o.setName("rank").setDescription("الرتبة الجديدة").setRequired(true)))
    .addSubcommand(sc => sc.setName("demote").setDescription("تنزيل رتبة عسكري").addUserOption(o => o.setName("member").setDescription("العسكري").setRequired(true)).addStringOption(o => o.setName("rank").setDescription("الرتبة الجديدة").setRequired(true)))
    .addSubcommand(sc => sc.setName("unit").setDescription("تعديل يونت عسكري").addUserOption(o => o.setName("member").setDescription("العسكري").setRequired(true)).addStringOption(o => o.setName("unit").setDescription("اليونت الجديد").setRequired(true)))
    .addSubcommand(sc => sc.setName("remove").setDescription("إزالة عسكري من القطاع").addUserOption(o => o.setName("member").setDescription("العسكري").setRequired(true)))
    .addSubcommand(sc => sc.setName("list").setDescription("عرض أفراد قطاع").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)))
    .addSubcommand(sc => sc.setName("role-create").setDescription("إنشاء رتبة Discord من رتب القطاع").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("rank").setDescription("اسم الرتبة").setRequired(true)))
    .addSubcommand(sc => sc.setName("role-assign").setDescription("منح رتبة قطاع لعضو").addUserOption(o => o.setName("member").setDescription("العضو").setRequired(true)).addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("rank").setDescription("اسم الرتبة").setRequired(true)))
    .addSubcommand(sc => sc.setName("role-remove").setDescription("إزالة رتبة قطاع من عضو").addUserOption(o => o.setName("member").setDescription("العضو").setRequired(true)).addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("rank").setDescription("اسم الرتبة").setRequired(true)))
    .addSubcommand(sc => sc.setName("profile").setDescription("عرض الملف العسكري").addUserOption(o => o.setName("member").setDescription("العسكري")))
    .addSubcommand(sc => sc.setName("check-in").setDescription("تسجيل دخول للمباشرة العسكرية"))
    .addSubcommand(sc => sc.setName("check-out").setDescription("تسجيل خروج وإنهاء المباشرة"))
    .addSubcommand(sc => sc.setName("wings-add").setDescription("إضافة ونقات لعسكري").addUserOption(o => o.setName("member").setDescription("العسكري").setRequired(true)).addIntegerOption(o => o.setName("amount").setDescription("عدد الونقات").setRequired(true).setMinValue(1).setMaxValue(100)))
    .addSubcommand(sc => sc.setName("wings-remove").setDescription("خصم ونقات من عسكري").addUserOption(o => o.setName("member").setDescription("العسكري").setRequired(true)).addIntegerOption(o => o.setName("amount").setDescription("عدد الونقات").setRequired(true).setMinValue(1).setMaxValue(100)))
    .addSubcommand(sc => sc.setName("identity-set").setDescription("تحديث رقم هوية عسكري").addUserOption(o => o.setName("member").setDescription("العسكري").setRequired(true)).addStringOption(o => o.setName("identity").setDescription("رقم الهوية").setRequired(true).setMaxLength(40)))
    .addSubcommand(sc => sc.setName("name-set").setDescription("تحديث الاسم الرسمي للعسكري").addUserOption(o => o.setName("member").setDescription("العسكري").setRequired(true)).addStringOption(o => o.setName("name").setDescription("اسم العسكري").setRequired(true).setMaxLength(80))),
  new SlashCommandBuilder().setName("sector").setDescription("إدارة القطاعات والوظائف والرتب").setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sc => sc.setName("add").setDescription("إضافة قطاع").addStringOption(o => o.setName("name").setDescription("اسم القطاع").setRequired(true)))
    .addSubcommand(sc => sc.setName("job").setDescription("إضافة وظيفة إلى قطاع").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("name").setDescription("اسم الوظيفة").setRequired(true)))
    .addSubcommand(sc => sc.setName("rank").setDescription("إضافة رتبة إلى وظيفة").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("job").setDescription("اسم الوظيفة").setRequired(true)).addStringOption(o => o.setName("name").setDescription("اسم الرتبة").setRequired(true)))
    .addSubcommand(sc => sc.setName("manager").setDescription("تعيين مسؤول للقطاع").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addUserOption(o => o.setName("user").setDescription("عضو السيرفر المسؤول").setRequired(true)))
    .addSubcommand(sc => sc.setName("job-manager").setDescription("تعيين مسؤول لوظيفة").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("job").setDescription("اسم الوظيفة").setRequired(true)).addUserOption(o => o.setName("user").setDescription("عضو السيرفر المسؤول").setRequired(true)))
    .addSubcommand(sc => sc.setName("list").setDescription("عرض القطاعات والوظائف والرتب")),
  new SlashCommandBuilder().setName("jobs").setDescription("لوحة موحدة للوظائف والقطاعات والرتب والتوظيف")
    .addSubcommand(sc => sc.setName("sector-add").setDescription("إضافة قطاع").addStringOption(o => o.setName("name").setDescription("اسم القطاع").setRequired(true)))
    .addSubcommand(sc => sc.setName("job-add").setDescription("إضافة وظيفة داخل قطاع").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("name").setDescription("اسم الوظيفة").setRequired(true)))
    .addSubcommand(sc => sc.setName("rank-add").setDescription("إضافة رتبة لوظيفة").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("job").setDescription("اسم الوظيفة").setRequired(true)).addStringOption(o => o.setName("name").setDescription("اسم الرتبة").setRequired(true)))
    .addSubcommand(sc => sc.setName("manager-set").setDescription("تعيين مسؤول قطاع").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addUserOption(o => o.setName("user").setDescription("المسؤول").setRequired(true)))
    .addSubcommand(sc => sc.setName("job-manager-set").setDescription("تعيين مسؤول وظيفة").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("job").setDescription("اسم الوظيفة").setRequired(true)).addUserOption(o => o.setName("user").setDescription("المسؤول").setRequired(true)))
    .addSubcommand(sc => sc.setName("sector-list").setDescription("عرض القطاعات والوظائف والرتب"))
     .addSubcommand(sc => sc.setName("role-set").setDescription("تحديد رتبة Discord التي تمنح عند قبول طلب الوظيفة").addStringOption(o => o.setName("sector").setDescription("القطاع").setRequired(true)).addStringOption(o => o.setName("job").setDescription("الوظيفة").setRequired(true)).addRoleOption(o => o.setName("role").setDescription("الرتبة بعد القبول").setRequired(true)))
    .addSubcommand(sc => sc.setName("apply").setDescription("تقديم طلب توظيف").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true).setMaxLength(40)).addStringOption(o => o.setName("job").setDescription("الوظيفة").setRequired(true).setMaxLength(60)).addStringOption(o => o.setName("note").setDescription("نبذة عن طلبك").setMaxLength(500)))
    .addSubcommand(sc => sc.setName("applications").setDescription("عرض طلبات التوظيف التي يمكنك مراجعتها"))
    .addSubcommand(sc => sc.setName("review").setDescription("قبول أو رفض طلب توظيف").addStringOption(o => o.setName("id").setDescription("رقم الطلب").setRequired(true)).addStringOption(o => o.setName("decision").setDescription("القرار").setRequired(true).addChoices({name:"قبول",value:"approved"},{name:"رفض",value:"rejected"}))),
  new SlashCommandBuilder().setName("minidress").setDescription("إدارة القطاعات والوظائف والرتب")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sc => sc.setName("add").setDescription("إضافة قطاع").addStringOption(o => o.setName("name").setDescription("اسم القطاع").setRequired(true)))
    .addSubcommand(sc => sc.setName("job").setDescription("إضافة وظيفة إلى قطاع").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("name").setDescription("اسم الوظيفة").setRequired(true)))
    .addSubcommand(sc => sc.setName("rank").setDescription("إضافة رتبة إلى وظيفة").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("job").setDescription("اسم الوظيفة").setRequired(true)).addStringOption(o => o.setName("name").setDescription("اسم الرتبة").setRequired(true)))
    .addSubcommand(sc => sc.setName("manager").setDescription("تعيين مسؤول للقطاع").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addUserOption(o => o.setName("user").setDescription("المسؤول").setRequired(true)))
    .addSubcommand(sc => sc.setName("job-manager").setDescription("تعيين مسؤول لوظيفة").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("job").setDescription("اسم الوظيفة").setRequired(true)).addUserOption(o => o.setName("user").setDescription("المسؤول").setRequired(true)))
    .addSubcommand(sc => sc.setName("list").setDescription("عرض القطاعات والوظائف والرتب")),
  new SlashCommandBuilder().setName("town").setDescription("أنظمة NIGHT CITY RP الإضافية")
    .addSubcommand(sc => sc.setName("status").setDescription("عرض حالة السيرفر"))
    .addSubcommand(sc => sc.setName("status-set").setDescription("تحديث حالة السيرفر").addStringOption(o => o.setName("text").setDescription("الحالة الجديدة").setRequired(true).setMaxLength(180)))
    .addSubcommand(sc => sc.setName("trip-start").setDescription("بدء رحلة").addStringOption(o => o.setName("owner").setDescription("صاحب الرحلة").setRequired(true).setMaxLength(80)).addStringOption(o => o.setName("time").setDescription("وقت الرحلة").setRequired(true).setMaxLength(60)).addStringOption(o => o.setName("assistant").setDescription("مساعد الرحلة").setMaxLength(80)).addStringOption(o => o.setName("news").setDescription("أخبار الرحلة").setMaxLength(500)))
    .addSubcommand(sc => sc.setName("trip-end").setDescription("إنهاء الرحلة الحالية"))
    .addSubcommand(sc => sc.setName("trip-hurricane").setDescription("إنهاء الرحلة الحالية وتجديدها").addStringOption(o => o.setName("owner").setDescription("صاحب الرحلة الجديدة").setRequired(true).setMaxLength(80)).addStringOption(o => o.setName("time").setDescription("وقت الرحلة الجديدة").setRequired(true).setMaxLength(60)).addStringOption(o => o.setName("assistant").setDescription("مساعد الرحلة الجديدة").setMaxLength(80)).addStringOption(o => o.setName("news").setDescription("أخبار الرحلة الجديدة").setMaxLength(500)))
    .addSubcommand(sc => sc.setName("trip-list").setDescription("عرض الرحلة الحالية"))
    .addSubcommand(sc => sc.setName("inventory").setDescription("عرض الحقيبة").addUserOption(o => o.setName("member").setDescription("العضو").setRequired(false)))
    .addSubcommand(sc => sc.setName("inventory-add").setDescription("إضافة غرض للحقيبة").addUserOption(o => o.setName("member").setDescription("العضو").setRequired(true)).addStringOption(o => o.setName("item").setDescription("اسم الغرض").setRequired(true).setMaxLength(60)).addIntegerOption(o => o.setName("quantity").setDescription("الكمية").setRequired(true).setMinValue(1).setMaxValue(999)))
    .addSubcommand(sc => sc.setName("inventory-remove").setDescription("حذف غرض من الحقيبة").addUserOption(o => o.setName("member").setDescription("العضو").setRequired(true)).addStringOption(o => o.setName("item").setDescription("اسم الغرض").setRequired(true).setMaxLength(60)).addIntegerOption(o => o.setName("quantity").setDescription("الكمية").setRequired(true).setMinValue(1).setMaxValue(999)))
    .addSubcommand(sc => sc.setName("storage-list").setDescription("عرض مستودع المستلزمات"))
    .addSubcommand(sc => sc.setName("storage-role").setDescription("تحديد رتبة الوصول لمستودع الشرطة").addRoleOption(o => o.setName("role").setDescription("رتبة الشرطة").setRequired(true)))
    .addSubcommand(sc => sc.setName("storage-add").setDescription("إضافة مستلزمات آمنة للمستودع").addStringOption(o => o.setName("item").setDescription("اسم المستلزم").setRequired(true).setMaxLength(60)).addIntegerOption(o => o.setName("quantity").setDescription("الكمية").setRequired(true).setMinValue(1).setMaxValue(999)))
    .addSubcommand(sc => sc.setName("storage-remove").setDescription("صرف مستلزمات من المستودع").addStringOption(o => o.setName("item").setDescription("اسم المستلزم").setRequired(true).setMaxLength(60)).addIntegerOption(o => o.setName("quantity").setDescription("الكمية").setRequired(true).setMinValue(1).setMaxValue(999)))
    .addSubcommand(sc => sc.setName("medic-role").setDescription("تحديد رتبة المسعفين").addRoleOption(o => o.setName("role").setDescription("رتبة المسعفين").setRequired(true)))
    .addSubcommand(sc => sc.setName("revive").setDescription("تسجيل إنعاش تمثيلي لعضو").addUserOption(o => o.setName("member").setDescription("العضو").setRequired(true)))
    .addSubcommand(sc => sc.setName("phone-set").setDescription("تحديث حالة حسابك في الجوال").addStringOption(o => o.setName("status").setDescription("الحالة").setRequired(true).setMaxLength(100)))
    .addSubcommand(sc => sc.setName("phone-message").setDescription("إرسال رسالة خاصة عبر الجوال").addUserOption(o => o.setName("member").setDescription("المستلم").setRequired(true)).addStringOption(o => o.setName("text").setDescription("الرسالة").setRequired(true).setMaxLength(1000)))
    .addSubcommand(sc => sc.setName("car-add").setDescription("تسجيل مركبة لعضو").addUserOption(o => o.setName("member").setDescription("المالك").setRequired(true)).addStringOption(o => o.setName("vehicle").setDescription("اسم المركبة").setRequired(true).setMaxLength(80)))
    .addSubcommand(sc => sc.setName("car-list").setDescription("عرض المركبات المسجلة").addUserOption(o => o.setName("member").setDescription("العضو").setRequired(false)))
    .addSubcommand(sc => sc.setName("shop-add").setDescription("إضافة منتج للمتجر").addStringOption(o => o.setName("item").setDescription("اسم المنتج").setRequired(true).setMaxLength(60)).addIntegerOption(o => o.setName("price").setDescription("السعر").setRequired(true).setMinValue(1)).addIntegerOption(o => o.setName("stock").setDescription("المخزون").setRequired(true).setMinValue(0).setMaxValue(9999)))
    .addSubcommand(sc => sc.setName("shop-list").setDescription("عرض منتجات المتجر"))
    .addSubcommand(sc => sc.setName("shop-buy").setDescription("شراء منتج من المتجر").addStringOption(o => o.setName("item").setDescription("اسم المنتج").setRequired(true).setMaxLength(60)).addIntegerOption(o => o.setName("quantity").setDescription("الكمية").setRequired(true).setMinValue(1).setMaxValue(99)))
    .addSubcommand(sc => sc.setName("social").setDescription("منصة NIGHT CITY RP الاجتماعية").addStringOption(o => o.setName("action").setDescription("العملية").setRequired(true).addChoices({name:"نشر منشور",value:"post"},{name:"عرض المنشورات",value:"feed"})).addStringOption(o => o.setName("text").setDescription("محتوى المنشور").setMaxLength(500)))
    .addSubcommand(sc => sc.setName("darkchat").setDescription("تطبيق Dark Chat التمثيلي").addStringOption(o => o.setName("action").setDescription("العملية").setRequired(true).addChoices({name:"نشر مجهول",value:"post"},{name:"عرض الرسائل",value:"feed"})).addStringOption(o => o.setName("text").setDescription("محتوى الرسالة").setMaxLength(400))),



  new SlashCommandBuilder().setName("trips").setDescription("نظام الرحلات")
    .addSubcommand(sc => sc.setName("start").setDescription("بدء رحلة").addStringOption(o => o.setName("owner").setDescription("صاحب الرحلة").setRequired(true).setMaxLength(80)).addStringOption(o => o.setName("time").setDescription("وقت الرحلة").setRequired(true).setMaxLength(60)).addStringOption(o => o.setName("assistant").setDescription("مساعد الرحلة").setMaxLength(80)).addStringOption(o => o.setName("news").setDescription("أخبار الرحلة").setMaxLength(500)))
    .addSubcommand(sc => sc.setName("end").setDescription("إنهاء الرحلة الحالية"))
    .addSubcommand(sc => sc.setName("hurricane").setDescription("إنهاء الرحلة وتجديدها").addStringOption(o => o.setName("owner").setDescription("صاحب الرحلة الجديدة").setRequired(true).setMaxLength(80)).addStringOption(o => o.setName("time").setDescription("وقت الرحلة الجديدة").setRequired(true).setMaxLength(60)).addStringOption(o => o.setName("assistant").setDescription("مساعد الرحلة").setMaxLength(80)).addStringOption(o => o.setName("news").setDescription("أخبار الرحلة").setMaxLength(500)))
    .addSubcommand(sc => sc.setName("list").setDescription("عرض الرحلة الحالية")),
  new SlashCommandBuilder().setName("hospital").setDescription("نظام المستشفى والمسعفين")
    .addSubcommand(sc => sc.setName("medic-role").setDescription("تحديد رتبة المسعفين").addRoleOption(o => o.setName("role").setDescription("رتبة المسعفين").setRequired(true)))
    .addSubcommand(sc => sc.setName("revive").setDescription("تسجيل إنعاش تمثيلي لعضو").addUserOption(o => o.setName("member").setDescription("العضو").setRequired(true))),
  new SlashCommandBuilder().setName("police").setDescription("نظام الشرطة والمستودع")
    .addSubcommand(sc => sc.setName("storage-list").setDescription("عرض مستودع المستلزمات"))
    .addSubcommand(sc => sc.setName("storage-role").setDescription("تحديد رتبة الوصول للمستودع").addRoleOption(o => o.setName("role").setDescription("رتبة الشرطة").setRequired(true)))
    .addSubcommand(sc => sc.setName("storage-add").setDescription("إضافة مستلزمات آمنة").addStringOption(o => o.setName("item").setDescription("اسم المستلزم").setRequired(true).setMaxLength(60)).addIntegerOption(o => o.setName("quantity").setDescription("الكمية").setRequired(true).setMinValue(1).setMaxValue(999)))
    .addSubcommand(sc => sc.setName("storage-remove").setDescription("صرف مستلزمات").addStringOption(o => o.setName("item").setDescription("اسم المستلزم").setRequired(true).setMaxLength(60)).addIntegerOption(o => o.setName("quantity").setDescription("الكمية").setRequired(true).setMinValue(1).setMaxValue(999))),
  new SlashCommandBuilder().setName("manufacturing").setDescription("نظام التصنيع وجمع المنتجات")
    .addSubcommand(sc => sc.setName("recipe-add").setDescription("إضافة وصفة تصنيع").addStringOption(o => o.setName("name").setDescription("اسم الوصفة").setRequired(true).setMaxLength(60)).addStringOption(o => o.setName("material").setDescription("المادة المطلوبة").setRequired(true).setMaxLength(60)).addIntegerOption(o => o.setName("material-quantity").setDescription("كمية المادة لكل دفعة").setRequired(true).setMinValue(1).setMaxValue(999)).addStringOption(o => o.setName("output").setDescription("المنتج الناتج").setRequired(true).setMaxLength(60)).addIntegerOption(o => o.setName("output-quantity").setDescription("كمية الناتج لكل دفعة").setRequired(true).setMinValue(1).setMaxValue(999)))
    .addSubcommand(sc => sc.setName("recipe-list").setDescription("عرض وصفات التصنيع"))
    .addSubcommand(sc => sc.setName("produce").setDescription("تصنيع دفعة من وصفة").addStringOption(o => o.setName("recipe").setDescription("اسم الوصفة").setRequired(true).setMaxLength(60)).addIntegerOption(o => o.setName("batches").setDescription("عدد الدفعات").setRequired(true).setMinValue(1).setMaxValue(50)))
    .addSubcommand(sc => sc.setName("collect").setDescription("استلام المنتجات المصنّعة").addStringOption(o => o.setName("recipe").setDescription("اسم الوصفة").setRequired(true).setMaxLength(60))),
  new SlashCommandBuilder().setName("employment").setDescription("نظام التوظيف بين قطاعات NIGHT CITY RP")
    .addSubcommand(sc => sc.setName("apply").setDescription("تقديم طلب توظيف").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true).setMaxLength(40)).addStringOption(o => o.setName("job").setDescription("الوظيفة").setRequired(true).setMaxLength(60)).addStringOption(o => o.setName("note").setDescription("نبذة عن طلبك").setMaxLength(500)))
    .addSubcommand(sc => sc.setName("list").setDescription("عرض طلبات التوظيف"))
    .addSubcommand(sc => sc.setName("review").setDescription("قبول أو رفض طلب توظيف").addStringOption(o => o.setName("id").setDescription("رقم الطلب").setRequired(true)).addStringOption(o => o.setName("decision").setDescription("قرار الطلب").setRequired(true).addChoices({name:"قبول",value:"approved"},{name:"رفض",value:"rejected"}))),
  new SlashCommandBuilder().setName("property").setDescription("نظام المنازل والمقرات")
    .addSubcommand(sc => sc.setName("add").setDescription("إضافة عقار للشراء").addStringOption(o => o.setName("name").setDescription("اسم العقار").setRequired(true).setMaxLength(60)).addStringOption(o => o.setName("type").setDescription("نوع العقار").setRequired(true).addChoices({name:"منزل",value:"home"},{name:"مقر",value:"headquarters"})).addIntegerOption(o => o.setName("price").setDescription("السعر").setRequired(true).setMinValue(1)))
    .addSubcommand(sc => sc.setName("list").setDescription("عرض المنازل والمقرات"))
    .addSubcommand(sc => sc.setName("buy").setDescription("شراء منزل أو مقر").addStringOption(o => o.setName("name").setDescription("اسم العقار").setRequired(true).setMaxLength(60)))
    .addSubcommand(sc => sc.setName("my").setDescription("عرض ممتلكاتي")),


  new SlashCommandBuilder().setName("resources").setDescription("نظام مواقع جمع الموارد العامة")
    .addSubcommand(sc => sc.setName("site-add").setDescription("إضافة موقع جمع موارد").addStringOption(o => o.setName("name").setDescription("اسم الموقع").setRequired(true).setMaxLength(60)).addStringOption(o => o.setName("material").setDescription("نوع المورد").setRequired(true).addChoices({name:"خشب",value:"خشب"},{name:"حجر",value:"حجر"},{name:"معدن",value:"معدن"},{name:"قماش",value:"قماش"},{name:"طعام",value:"طعام"},{name:"ماء",value:"ماء"})))
    .addSubcommand(sc => sc.setName("site-list").setDescription("عرض مواقع جمع الموارد"))
    .addSubcommand(sc => sc.setName("collect").setDescription("جمع مورد من موقع").addStringOption(o => o.setName("site").setDescription("اسم الموقع").setRequired(true).setMaxLength(60)))
    .addSubcommand(sc => sc.setName("site-remove").setDescription("حذف موقع جمع موارد").addStringOption(o => o.setName("name").setDescription("اسم الموقع").setRequired(true).setMaxLength(60))),

].map(x => x.toJSON());
async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(TOKEN);
  const applicationId = client.application.id;
  if (GUILD_ID) await rest.put(Routes.applicationGuildCommands(applicationId, GUILD_ID), { body: commands });
  else await rest.put(Routes.applicationCommands(applicationId), { body: commands });
}

client.once("ready", async () => {
  console.log("NIGHT CITY RP BOT online: " + client.user.tag);
  try {
    const firstGuild = GUILD_ID || client.guilds.cache.first()?.id;
    if (firstGuild) await loadCloudDatabase(firstGuild);
    else console.warn("No guild found; persistent state will load after a guild is available.");
  } catch (e) { console.error("Persistent database initialization failed:", e); }
  try { await registerCommands(); console.log("Slash commands registered."); }
  catch (e) { console.error("Command registration failed:", e); }
  try {
    const salaryGuildId = GUILD_ID || STATE_GUILD_ID || client.guilds.cache.first()?.id;
    if (salaryGuildId) {
      ensureSalarySystem(salaryGuildId);
      saveDatabase();
      console.log("Salary system initialized for guild:", salaryGuildId);
      setInterval(async () => {
        const guild = client.guilds.cache.get(salaryGuildId) ||
          await client.guilds.fetch(salaryGuildId).catch(error => {
            console.error("Salary guild lookup failed:", error.message);
            return null;
          });
        if (guild) await runSalaryScheduler(guild);
      }, 60 * 1000);
      const guild = client.guilds.cache.get(salaryGuildId);
      if (guild) await runSalaryScheduler(guild);
    } else {
      console.warn("Salary scheduler waiting for a configured guild.");
    }
  } catch (e) { console.error("Salary scheduler initialization failed:", e.message); }
});

client.on("interactionCreate", async i => {
  try {
    if (i.isChatInputCommand()) {
      // Acknowledge regular slash commands immediately so slow Discord/Supabase work
      // cannot exceed Discord's interaction response deadline. Public panel commands
      // and commands that already defer explicitly keep their original behavior.
      if (!["panel", "send-message", "setup", "panels", "laws"].includes(i.commandName)) {
        await i.deferReply({ ephemeral: true });
        i.reply = (options) => {
          if (options && typeof options === "object" && !Array.isArray(options)) {
            const payload = { ...options };
            delete payload.ephemeral;
            delete payload.fetchReply;
            return i.editReply(payload);
          }
          return i.editReply(options);
        };
      }
      if (i.commandName === "activate") {
        const target = i.options.getMember("member", true);
        const role = i.options.getRole("role", true);
        if (!role.editable || role.position >= i.guild.members.me.roles.highest.position)
          return i.reply({ content: "ارفع رتبة البوت فوق الرتبة المطلوبة وتأكد أن لديه صلاحية إدارة الرتب.", ephemeral: true });
        await target.roles.add(role, "NIGHT CITY RP member activation");
        return i.reply({ content: "تم تفعيل " + target + " ومنحه رتبة " + role + ".", ephemeral: true });
      }
      if (i.commandName === "panel" || i.commandName === "send-message") return i.reply({ ...mainControlPanel(), ephemeral: false });

      if (i.commandName === "salary") {
        if (!isAdmin(i)) return i.reply({ content: "إعداد الرواتب وإدارة الميزانيات للإدارة فقط.", ephemeral: true });
        const system = ensureSalarySystem(i.guild.id);
        const action = i.options.getSubcommand();
        if (action === "setup") return i.reply({ ...salaryPanelPayload(i.guild.id), ephemeral: true });
        if (action === "status") {
          const rows = SALARY_GROUPS.map(group =>
            "**" + group.label + "** — " + Number(system.budgets[group.key] || 0).toLocaleString("en-US") +
            " ريال — " + (system.groups[group.key]?.roleIds || []).length + " رتبة مربوطة"
          ).join("\n");
          return i.reply({ embeds: [makeEmbed("حالة الرواتب والميزانيات",
            rows + "\n\n**موعد الصرف القادم:** " +
            (system.nextRunAt ? new Date(system.nextRunAt).toLocaleString("ar-SA") : "يبدأ بعد ربط أول مجموعة رتب."),
            0xC9A227)], ephemeral: true });
        }
        const sectorKey = i.options.getString("sector", true);
        const amount = i.options.getInteger("amount", true);
        const reason = i.options.getString("reason", true).trim();
        const spend = action === "budget-deduct";
        const current = Number(system.budgets[sectorKey] || 0);
        if (spend && current < amount) return i.reply({ content: "رصيد ميزانية هذا القطاع لا يكفي. المتاح: " + current.toLocaleString("en-US") + " ريال.", ephemeral: true });
        system.budgets[sectorKey] = current + (spend ? -amount : amount);
        system.ledger.push({ sector: sectorKey, type: spend ? "خصم" : "إضافة", amount, reason, actorId: i.user.id, createdAt: new Date().toISOString() });
        if (sectorKey === "cia") {
          db.ciaFinance ||= {};
          db.ciaFinance[i.guild.id] = { ...(db.ciaFinance[i.guild.id] || {}), balance: system.budgets.cia, ledger: system.ledger.filter(x => x.sector === "cia") };
        }
        saveDatabase();
        return i.reply({ embeds: [makeEmbed("تم تحديث ميزانية " + SALARY_GROUPS.find(x => x.key === sectorKey).label,
          "**العملية:** " + (spend ? "خصم" : "إضافة") +
          "\n**المبلغ:** " + amount.toLocaleString("en-US") +
          "\n**الرصيد الجديد:** " + system.budgets[sectorKey].toLocaleString("en-US") + " ريال" +
          "\n**السبب:** " + reason, 0xC9A227)], ephemeral: true });
      }

      if (i.commandName === "identity") {
        const action = i.options.getSubcommand();
        if (action === "create") {
          const existing = await supabaseRequest("identities?guild_id=eq." + i.guild.id + "&user_id=eq." + i.user.id + "&select=id");
          if (existing.length >= 4) return i.reply({ content: "وصلت إلى الحد الأعلى: أربع هويات.", ephemeral: true });
          const identity = {
            id: "LT-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase(),
            guild_id: i.guild.id, user_id: i.user.id,
            name: i.options.getString("name", true),
            age: i.options.getInteger("age", true),
            city: i.options.getString("city", true),
            gender: i.options.getString("gender", true), status: "pending"
          };
          await supabaseRequest("identities", "POST", identity, "return=minimal");
          const review = db.config.reviewChannelId ? await i.guild.channels.fetch(db.config.reviewChannelId).catch(() => null) : null;
          if (review) {
            const row = new ActionRowBuilder().addComponents(
              button("identity_accept_" + identity.id, "اعتماد الهوية", ButtonStyle.Success),
              button("identity_reject_" + identity.id, "رفض الهوية", ButtonStyle.Danger)
            );
            await review.send({ embeds: [makeEmbed("طلب هوية جديد", "**العضو:** " + i.user + "\n**رقم الهوية:** " + identity.id +
              "\n**الاسم:** " + identity.name + "\n**العمر:** " + identity.age + "\n**المدينة:** " + identity.city + "\n**الجنس:** " + identity.gender)], components: [row] });
          }
          await i.user.send("تم استلام طلب هويتك في NIGHT CITY RP. رقم الهوية: **" + identity.id + "**. الحالة: بانتظار الاعتماد.").catch(() => {});
          return i.reply({ content: "تم إرسال طلب الهوية للإدارة. رقمها: **" + identity.id + "**", ephemeral: true });
        }
        if (action === "list") {
          const rows = await supabaseRequest("identities?guild_id=eq." + i.guild.id + "&user_id=eq." + i.user.id + "&select=id,name,age,city,gender,status&order=created_at.asc");
          const body = rows.length ? rows.map(x => "**" + x.id + "** — " + x.name + "، " + x.age + " — " + x.city + " — " + x.status).join("\n") : "لا توجد هويات مسجلة.";
          return i.reply({ embeds: [makeEmbed("هوياتي", body)], ephemeral: true });
        }
        if (action === "delete") {
          const id = i.options.getString("id", true);
          const rows = await supabaseRequest("identities?id=eq." + encodeURIComponent(id) + "&guild_id=eq." + i.guild.id + "&user_id=eq." + i.user.id + "&select=id", "GET");
          if (!rows.length) return i.reply({ content: "لم يتم العثور على هوية تخصك بهذا الرقم.", ephemeral: true });
          await supabaseRequest("identities?id=eq." + encodeURIComponent(id) + "&guild_id=eq." + i.guild.id + "&user_id=eq." + i.user.id, "DELETE");
          return i.reply({ content: "تم حذف الهوية **" + id + "**.", ephemeral: true });
        }
        if (!isAdmin(i)) return i.reply({ content: "هذا الخيار للإدارة فقط.", ephemeral: true });
        if (action === "registry") {
          const member = i.options.getUser("member", true);
          const rows = await supabaseRequest("identities?guild_id=eq." + i.guild.id + "&user_id=eq." + member.id + "&select=id,name,age,city,gender,status&order=created_at.asc");
          const body = rows.length ? rows.map(x => "**" + x.id + "** — " + x.name + "، " + x.age + " — " + x.city + " — " + x.gender + " — " + x.status).join("\n") : "لا توجد هويات لهذا العضو.";
          return i.reply({ embeds: [makeEmbed("سجل هويات " + member.username, body)], ephemeral: true });
        }
        if (action === "fingerprint") {
          const id = i.options.getString("id", true);
          const rows = await supabaseRequest("identities?id=eq." + encodeURIComponent(id) + "&guild_id=eq." + i.guild.id + "&select=id,user_id,name,age,city,gender,status");
          if (!rows.length) return i.reply({ content: "لا توجد بصمة مطابقة لرقم الهوية.", ephemeral: true });
          const x = rows[0];
          return i.reply({ embeds: [makeEmbed("نتيجة جهاز التبصيم", "**رقم الهوية:** " + x.id + "\n**صاحب الهوية:** <@" + x.user_id + ">\n**الاسم:** " + x.name + "\n**العمر:** " + x.age + "\n**المدينة:** " + x.city + "\n**الجنس:** " + x.gender + "\n**الحالة:** " + x.status)], ephemeral: true });
        }
      }
      if (i.commandName === "money") {
        const action = i.options.getSubcommand();
        if (action === "manager-role") {
          if (!isAdmin(i)) return i.reply({ content: "تحديد رتبة إدارة البنك للإدارة العليا فقط.", ephemeral: true });
          const role = i.options.getRole("role", true);
          db.config.bankManagerRoleId = role.id;
          saveDatabase();
          return i.reply({ content: "تم تحديد رتبة **" + role.name + "** لإضافة وخصم الأموال في البنك.", ephemeral: true });
        }
        if (action === "balance") {
          const account = await ensureBankAccount(i.guild.id, i.user.id);
          return i.reply({ embeds: [makeEmbed("حساب NIGHT CITY RP BANK", "**صاحب الحساب:** " + i.user + "\n**رقم الحساب العام:** " + account.account_id + "\n**الرصيد:** " + Number(account.balance).toLocaleString("en-US"))], ephemeral: true });
        }
        if (action === "statement") {
          const rows = await supabaseRequest("bank_balances?guild_id=eq." + i.guild.id + "&user_id=eq." + i.user.id + "&select=account_id,balance,created_at,updated_at");
          const account = rows[0] || await ensureBankAccount(i.guild.id, i.user.id);
          const created = account.created_at ? new Date(account.created_at).toLocaleString("ar-SA") : "غير متاح";
          const updated = account.updated_at ? new Date(account.updated_at).toLocaleString("ar-SA") : "لا توجد عمليات مسجلة";
          const ledger = await supabaseRequest("bank_ledger?guild_id=eq." + i.guild.id +
            "&or=(actor_id.eq." + i.user.id + ",target_id.eq." + i.user.id + ")" +
            "&select=action,amount,actor_id,target_id,created_at&order=created_at.desc&limit=8");
          const actionLabels = { add: "إيداع", deduct: "خصم", transfer: "تحويل" };
          const history = ledger.length ? ledger.map((entry, index) => {
            let direction = actionLabels[entry.action] || entry.action;
            if (entry.action === "transfer") direction += entry.actor_id === i.user.id
              ? " إلى <@" + entry.target_id + ">"
              : " من <@" + entry.actor_id + ">";
            else if (entry.action === "add") direction += " بواسطة <@" + entry.actor_id + ">";
            else if (entry.action === "deduct") direction += " بواسطة <@" + entry.actor_id + ">";
            return (index + 1) + ". **" + direction + "** — " +
              Number(entry.amount).toLocaleString("en-US") + " — " +
              new Date(entry.created_at).toLocaleString("ar-SA");
          }).join("\n") : "لا توجد حركات مالية مسجلة حتى الآن.";
          return i.reply({ embeds: [makeEmbed("كشف حساب NIGHT CITY RP BANK",
            "**صاحب الحساب:** " + i.user + "\n**رقم الحساب:** " + account.account_id +
            "\n**الرصيد الحالي:** " + Number(account.balance).toLocaleString("en-US") +
            "\n**تاريخ فتح الحساب:** " + created + "\n**آخر تحديث للرصيد:** " + updated +
            "\n\n**آخر الحركات المالية:**\n" + history)], ephemeral: true });
        }
        if (action === "transfer") {
          const accountInput = i.options.getString("account", true).trim();
          const amount = i.options.getInteger("amount", true);
          let recipientRows = [];
          const mentionId = accountInput.match(/\d{15,22}/)?.[0];
          if (mentionId) recipientRows = await supabaseRequest("bank_balances?guild_id=eq." + i.guild.id + "&user_id=eq." + mentionId + "&select=user_id,account_id");
          if (!recipientRows.length) recipientRows = await supabaseRequest("bank_balances?guild_id=eq." + i.guild.id + "&account_id=eq." + encodeURIComponent(accountInput.toUpperCase()) + "&select=user_id,account_id");
          if (!recipientRows.length) return i.reply({ content: "لم يتم العثور على الحساب. اطلب من صاحبه استخدام /money balance لمعرفة رقم حسابه.", ephemeral: true });
          const targetId = recipientRows[0].user_id;
          if (targetId === i.user.id) return i.reply({ content: "لا يمكنك التحويل إلى حسابك نفسه.", ephemeral: true });
          await supabaseRequest("rpc/transfer_bank_balance", "POST", { p_guild_id: i.guild.id, p_actor_id: i.user.id, p_target_id: targetId, p_amount: amount });
          return i.reply({ content: "تم تحويل **" + amount.toLocaleString("en-US") + "** إلى <@" + targetId + "> بنجاح.", ephemeral: true });
        }
        const bankManager = db.config.bankManagerRoleId && i.member?.roles?.cache?.has(db.config.bankManagerRoleId);
        if (!isAdmin(i) && !bankManager) return i.reply({ content: "إضافة وخصم الأموال للإدارة أو رتبة إدارة البنك المحددة فقط.", ephemeral: true });
        const member = i.options.getUser("member", true);
        const amount = i.options.getInteger("amount", true);
        const kind = action === "add" ? "add" : "deduct";
        await supabaseRequest("rpc/adjust_bank_balance", "POST", { p_guild_id: i.guild.id, p_actor_id: i.user.id, p_target_id: member.id, p_amount: amount, p_action: kind });
        return i.reply({ content: (kind === "add" ? "تمت إضافة " : "تم خصم ") + amount.toLocaleString("en-US") + " إلى حساب " + member + ".", ephemeral: true });
      }
      if (i.commandName === "military") {
        const action = i.options.getSubcommand();
        const military = db.military ||= { sectors: {}, members: {} };
        military.sectors ||= {}; military.members ||= {};
        const clean = value => String(value || "").trim();
        const sectorFor = name => military.sectors[name];
        const canManage = name => isAdmin(i) || (sectorFor(name)?.managerIds || []).includes(i.user.id);
        const deny = "هذه العملية لمسؤول القطاع أو إدارة السيرفر فقط.";
        const rankRole = (guild, name) => guild.roles.cache.find(r => r.name === name) || null;
        const syncRankRole = async (member, sectorName, rankName) => {
          const sector = sectorFor(sectorName);
          if (!sector) return "القطاع غير موجود.";
          const wanted = rankRole(i.guild, rankName);
          const sectorRoles = (sector.ranks || []).map(n => rankRole(i.guild, n)).filter(Boolean);
          if (wanted && wanted.position >= i.guild.members.me.roles.highest.position) return "رتبة البوت يجب أن تكون أعلى من رتبة العسكري.";
          const remove = sectorRoles.filter(r => member.roles.cache.has(r.id) && r.id !== wanted?.id);
          if (remove.length) await member.roles.remove(remove, "NIGHT CITY RP military rank update");
          if (wanted && !member.roles.cache.has(wanted.id)) await member.roles.add(wanted, "NIGHT CITY RP military rank update");
          return wanted ? null : "تم تحديث السجل، لكن لم توجد رتبة Discord مطابقة للاسم؛ أنشئها عبر /military role-create.";
        };
        const formatHours = ms => {
          const totalMinutes = Math.floor(Math.max(0, ms) / 60000);
          return Math.floor(totalMinutes / 60) + " ساعة و" + (totalMinutes % 60) + " دقيقة";
        };
        const totalDutyMs = record => (record.duty?.totalMs || 0) +
          (record.duty?.activeSince ? Math.max(0, Date.now() - new Date(record.duty.activeSince).getTime()) : 0);
        const writeMilitaryLog = async (title, body) => {
          const ch = db.config?.logsChannelId ? await i.guild.channels.fetch(db.config.logsChannelId).catch(() => null) : null;
          if (ch) await ch.send({ embeds: [makeEmbed(title, body)] }).catch(() => {});
        };
        if (action === "login" || action === "profile") {
          const target = action === "login" ? i.user : (i.options.getUser("member") || i.user);
          const record = military.members[target.id];
          if (!record || record.guildId && record.guildId !== i.guild.id || record.status === "مفصول") {
            return i.reply({ content: action === "login" ? "لا يوجد لك سجل عسكري نشط." : "لا يوجد سجل عسكري نشط لهذا العضو.", ephemeral: true });
          }
          if (target.id !== i.user.id && !isAdmin(i) && !(military.sectors[record.sector]?.managerIds || []).includes(i.user.id)) {
            return i.reply({ content: "عرض ملفات العسكريين لمسؤول القطاع والإدارة فقط.", ephemeral: true });
          }
          const duty = record.duty ||= { totalMs: 0, sessions: [], activeSince: null };
          const sessions = duty.sessions || [];
          const recent = sessions.slice(-5).reverse().map((s,n) => (n+1) + ". " + new Date(s.checkIn).toLocaleString("ar-SA") + " ← " + new Date(s.checkOut).toLocaleString("ar-SA") + " (" + formatHours(s.durationMs) + ")").join("\n");
          const description = "**العسكري:** " + target + "\n**الاسم:** " + (record.name || target.username) +
            "\n**رقم الهوية:** " + (record.identityNumber || "غير مسجل") +
            "\n**القطاع:** " + record.sector + "\n**الرتبة:** " + record.rank +
            "\n**اليونت:** " + (record.unit || "غير محدد") +
            "\n**الونقات:** " + Number(record.wings || 0) +
            "\n**الحالة:** " + (duty.activeSince ? "🟢 مباشر الآن" : (record.status || "على رأس العمل")) +
            "\n**إجمالي ساعات المباشرة:** " + formatHours(totalDutyMs(record)) +
            "\n**عدد مرات المباشرة:** " + sessions.length +
            "\n**آخر تسجيل دخول:** " + (duty.activeSince ? new Date(duty.activeSince).toLocaleString("ar-SA") : (duty.lastCheckIn ? new Date(duty.lastCheckIn).toLocaleString("ar-SA") : "لا يوجد")) +
            "\n\n**آخر سجلات الدوام:**\n" + (recent || "لا توجد سجلات خروج مكتملة.");
          return i.reply({ embeds: [makeEmbed("╭・🎖️・الملف العسكري・╮", description, 0xC9A227)], ephemeral: true });
        }
        if (action === "check-in" || action === "check-out") {
          const record = military.members[i.user.id];
          if (!record || record.guildId && record.guildId !== i.guild.id || record.status === "مفصول") {
            return i.reply({ content: "لا يوجد لك ملف عسكري نشط. راجع مسؤول قطاعك.", ephemeral: true });
          }
          record.duty ||= { totalMs: 0, sessions: [], activeSince: null };
          record.duty.sessions ||= [];
          if (action === "check-in") {
            if (record.duty.activeSince) return i.reply({ content: "أنت مسجل دخول بالفعل منذ " + new Date(record.duty.activeSince).toLocaleString("ar-SA") + ".", ephemeral: true });
            record.duty.activeSince = new Date().toISOString();
            record.duty.lastCheckIn = record.duty.activeSince;
            record.status = "مباشر";
            saveDatabase();
            await writeMilitaryLog("تسجيل مباشرة عسكرية", "**العسكري:** " + i.user + "\n**القطاع:** " + record.sector + "\n**الرتبة:** " + record.rank + "\n**وقت الدخول:** " + new Date(record.duty.activeSince).toLocaleString("ar-SA"));
            return i.reply({ embeds: [makeEmbed("🟢 تم تسجيل الدخول", "تم بدء مباشرتك العسكرية.\n**وقت الدخول:** " + new Date(record.duty.activeSince).toLocaleString("ar-SA"))], ephemeral: true });
          }
          if (!record.duty.activeSince) return i.reply({ content: "لا يوجد تسجيل دخول مفتوح حتى تسجل الخروج.", ephemeral: true });
          const start = new Date(record.duty.activeSince), end = new Date(), durationMs = Math.max(0, end - start);
          record.duty.sessions.push({ checkIn: start.toISOString(), checkOut: end.toISOString(), durationMs });
          if (record.duty.sessions.length > 100) record.duty.sessions.splice(0, record.duty.sessions.length - 100);
          record.duty.totalMs = (record.duty.totalMs || 0) + durationMs;
          record.duty.lastCheckOut = end.toISOString();
          record.duty.activeSince = null;
          record.status = "على رأس العمل";
          saveDatabase();
          await writeMilitaryLog("تسجيل خروج عسكري", "**العسكري:** " + i.user + "\n**القطاع:** " + record.sector + "\n**مدة المباشرة:** " + formatHours(durationMs) + "\n**وقت الخروج:** " + end.toLocaleString("ar-SA"));
          return i.reply({ embeds: [makeEmbed("🔴 تم تسجيل الخروج", "انتهت مباشرتك.\n**مدة هذه المباشرة:** " + formatHours(durationMs) + "\n**إجمالي ساعاتك:** " + formatHours(totalDutyMs(record)))], ephemeral: true });
        }
        if (action === "sector-add") {
          if (!isAdmin(i)) return i.reply({ content: "إضافة القطاعات للإدارة العليا فقط.", ephemeral: true });
          const name = clean(i.options.getString("name", true));
          if (military.sectors[name]) return i.reply({ content: "القطاع موجود مسبقًا.", ephemeral: true });
          military.sectors[name] = { ranks: [], managerIds: [], color: 0xC9A227 };
          saveDatabase();
          return i.reply({ content: "تم إنشاء القطاع العسكري **" + name + "**.", ephemeral: true });
        }
        if (action === "rank-add") {
          const name = clean(i.options.getString("sector", true)), rank = clean(i.options.getString("rank", true));
          const sector = sectorFor(name);
          if (!sector) return i.reply({ content: "القطاع غير موجود.", ephemeral: true });
          if (!canManage(name)) return i.reply({ content: deny, ephemeral: true });
          sector.ranks ||= [];
          if (sector.ranks.includes(rank)) return i.reply({ content: "الرتبة موجودة مسبقًا.", ephemeral: true });
          sector.ranks.push(rank); saveDatabase();
          return i.reply({ content: "تمت إضافة رتبة **" + rank + "** إلى قطاع **" + name + "**. أنشئ رتبة Discord المطابقة عبر /military role-create.", ephemeral: true });
        }
        if (action === "manager-set") {
          if (!isAdmin(i)) return i.reply({ content: "تعيين مسؤولي القطاعات للإدارة العليا فقط.", ephemeral: true });
          const name = clean(i.options.getString("sector", true)), user = i.options.getUser("member", true);
          const sector = sectorFor(name);
          if (!sector) return i.reply({ content: "القطاع غير موجود. أضفه أولًا باستخدام /military sector-add.", ephemeral: true });
          sector.managerIds ||= [];
          if (!sector.managerIds.includes(user.id)) sector.managerIds.push(user.id);
          if (name === "CIA" && db.sectors?.CIA) {
            db.sectors.CIA.managerIds ||= [];
            if (!db.sectors.CIA.managerIds.includes(user.id)) db.sectors.CIA.managerIds.push(user.id);
          }
          await grantApplicationReviewAccess(i.guild, user.id);
          saveDatabase();
          await writeMilitaryLog("تعيين مسؤول قطاع", "**القطاع:** " + name + "\n**المسؤول:** " + user);
          return i.reply({ content: "تم تعيين " + user + " مسؤولًا عن قطاع **" + name + "**.", ephemeral: true });
        }
        if (action === "hire") {
          const target = i.options.getUser("member", true), name = clean(i.options.getString("sector", true)), rank = clean(i.options.getString("rank", true));
          const sector = sectorFor(name);
          if (!sector) return i.reply({ content: "القطاع غير موجود.", ephemeral: true });
          if (!canManage(name)) return i.reply({ content: deny, ephemeral: true });
          if (!(sector.ranks || []).includes(rank)) return i.reply({ content: "الرتبة غير مسجلة ضمن رتب القطاع. أضفها أولًا.", ephemeral: true });
          const previous = military.members[target.id];
          if (previous && previous.status !== "مفصول") return i.reply({ content: "لدى العضو سجل عسكري بالفعل في قطاع **" + previous.sector + "**. أزله أولًا قبل تعيينه من جديد.", ephemeral: true });
          const identityNumber = clean(i.options.getString("identity") || "");
          const unit = clean(i.options.getString("unit") || "");
          const record = military.members[target.id] = {
            guildId: i.guild.id, userId: target.id, name: target.username, identityNumber,
            sector: name, rank, unit, wings: 0, status: "على رأس العمل",
            hiredBy: i.user.id, hiredAt: new Date().toISOString(),
            duty: { totalMs: 0, sessions: [], activeSince: null }
          };
          const guildMember = await i.guild.members.fetch(target.id).catch(() => null);
          let roleNotice = "";
          if (guildMember) roleNotice = await syncRankRole(guildMember, name, rank) || "";
          saveDatabase();
          await writeMilitaryLog("تعيين عسكري جديد", "**العسكري:** " + target + "\n**القطاع:** " + name + "\n**الرتبة:** " + rank + "\n**بواسطة:** " + i.user);
          return i.reply({ content: "تم تسجيل " + target + " ضمن قطاع **" + name + "** برتبة **" + rank + "**." + (roleNotice ? "\nتنبيه: " + roleNotice : ""), ephemeral: true });
        }
        if (["promote","demote","unit","remove","wings-add","wings-remove","identity-set","name-set"].includes(action)) {
          const target = i.options.getUser("member", true), record = military.members[target.id];
          if (!record || record.guildId && record.guildId !== i.guild.id || record.status === "مفصول") return i.reply({ content: "لا يوجد سجل عسكري نشط لهذا العضو.", ephemeral: true });
          if (!canManage(record.sector)) return i.reply({ content: deny, ephemeral: true });
          if (action === "promote" || action === "demote") {
            const rank = clean(i.options.getString("rank", true)), sector = sectorFor(record.sector);
            if (!(sector?.ranks || []).includes(rank)) return i.reply({ content: "الرتبة المطلوبة غير موجودة في القطاع.", ephemeral: true });
            const oldRank = record.rank; record.rank = rank;
            const guildMember = await i.guild.members.fetch(target.id).catch(() => null);
            let roleNotice = guildMember ? await syncRankRole(guildMember, record.sector, rank) : "تعذر العثور على العضو داخل السيرفر؛ تم تحديث السجل فقط.";
            saveDatabase();
            await writeMilitaryLog(action === "promote" ? "ترقية عسكري" : "تعديل رتبة عسكري", "**العسكري:** " + target + "\n**من:** " + oldRank + "\n**إلى:** " + rank + "\n**القطاع:** " + record.sector + "\n**بواسطة:** " + i.user);
            return i.reply({ content: "تم تحديث رتبة " + target + " من **" + oldRank + "** إلى **" + rank + "**." + (roleNotice ? "\nتنبيه: " + roleNotice : ""), ephemeral: true });
          }
          if (action === "unit") {
            record.unit = clean(i.options.getString("unit", true));
            saveDatabase();
            return i.reply({ content: "تم تحديث يونت " + target + " إلى **" + record.unit + "**.", ephemeral: true });
          }
          if (action === "identity-set") {
            record.identityNumber = clean(i.options.getString("identity", true));
            saveDatabase();
            return i.reply({ content: "تم تحديث رقم هوية " + target + " إلى **" + record.identityNumber + "**.", ephemeral: true });
          }
          if (action === "name-set") {
            record.name = clean(i.options.getString("name", true));
            saveDatabase();
            return i.reply({ content: "تم تحديث الاسم الرسمي للعسكري إلى **" + record.name + "**.", ephemeral: true });
          }
          if (action === "wings-add" || action === "wings-remove") {
            const amount = i.options.getInteger("amount", true);
            const current = Number(record.wings || 0);
            if (action === "wings-remove" && current < amount) return i.reply({ content: "عدد الونقات المسجل أقل من العدد المطلوب خصمه.", ephemeral: true });
            record.wings = action === "wings-add" ? current + amount : current - amount;
            saveDatabase();
            await writeMilitaryLog("تحديث ونقات عسكري", "**العسكري:** " + target + "\n**العدد الحالي:** " + record.wings + "\n**بواسطة:** " + i.user);
            return i.reply({ content: "تم تحديث الونقات. العدد الحالي: **" + record.wings + "**.", ephemeral: true });
          }
          if (action === "remove") {
            const guildMember = await i.guild.members.fetch(target.id).catch(() => null);
            if (guildMember) {
              const roles = (sectorFor(record.sector)?.ranks || []).map(n => rankRole(i.guild,n)).filter(r => r && guildMember.roles.cache.has(r.id));
              if (roles.some(r => r.position >= i.guild.members.me.roles.highest.position)) return i.reply({ content: "رتبة البوت يجب أن تكون أعلى من رتب العسكري لإزالتها.", ephemeral: true });
              if (roles.length) await guildMember.roles.remove(roles, "NIGHT CITY RP military removal");
            }
            record.status = "مفصول"; record.removedBy = i.user.id; record.removedAt = new Date().toISOString();
            if (record.duty?.activeSince) {
              const start = new Date(record.duty.activeSince), end = new Date();
              const durationMs = Math.max(0, end - start);
              record.duty.sessions ||= [];
              record.duty.sessions.push({ checkIn: start.toISOString(), checkOut: end.toISOString(), durationMs, closedByRemoval: true });
              record.duty.totalMs = (record.duty.totalMs || 0) + durationMs;
              record.duty.activeSince = null;
            }
            saveDatabase();
            await writeMilitaryLog("إنهاء خدمة عسكري", "**العسكري:** " + target + "\n**القطاع:** " + record.sector + "\n**بواسطة:** " + i.user);
            return i.reply({ content: "تم إنهاء خدمة " + target + " وإزالة رتب القطاع المسجلة.", ephemeral: true });
          }
        }
        if (action === "list") {
          const name = clean(i.options.getString("sector", true)), sector = sectorFor(name);
          if (!sector) return i.reply({ content: "القطاع غير موجود.", ephemeral: true });
          if (!canManage(name)) return i.reply({ content: "عرض كشف أفراد القطاع لمسؤول القطاع والإدارة فقط.", ephemeral: true });
          const rows = Object.values(military.members).filter(x => x.guildId === i.guild.id && x.sector === name && x.status !== "مفصول");
          const body = rows.length ? rows.slice(0,40).map((x,n) => (n+1) + ". <@" + x.userId + "> — " + x.rank + " — " + (x.unit || "دون يونت") + " — " + (x.duty?.activeSince ? "🟢 مباشر" : "⚪ خارج المباشرة")).join("\n") : "لا يوجد أفراد مسجلون في هذا القطاع.";
          return i.reply({ embeds: [makeEmbed("كشف أفراد قطاع " + name, body + (rows.length > 40 ? "\n... وبقية الأفراد: " + (rows.length-40) : ""))], ephemeral: true });
        }
        if (action === "role-create") {
          const name = clean(i.options.getString("sector", true)), rank = clean(i.options.getString("rank", true)), sector = sectorFor(name);
          if (!sector) return i.reply({ content: "القطاع غير موجود.", ephemeral: true });
          if (!canManage(name)) return i.reply({ content: deny, ephemeral: true });
          if (!(sector.ranks || []).includes(rank)) return i.reply({ content: "أضف الرتبة إلى القطاع أولًا باستخدام /military rank-add.", ephemeral: true });
          const color = Number(sector.color || (name === "CIA" ? 0x111111 : name === "POLICE" ? 0x3498DB : 0xC9A227));
          const role = await getRole(i.guild, rank, color);
          if (role.editable && role.color !== color) await role.setColor(color).catch(() => {});
          return i.reply({ content: "تم تجهيز رتبة Discord **" + role.name + "** للقطاع **" + name + "**.", ephemeral: true });
        }
        if (action === "role-assign" || action === "role-remove") {
          const target = i.options.getUser("member", true), name = clean(i.options.getString("sector", true)), rank = clean(i.options.getString("rank", true));
          const sector = sectorFor(name);
          if (!sector) return i.reply({ content: "القطاع غير موجود.", ephemeral: true });
          if (!canManage(name)) return i.reply({ content: deny, ephemeral: true });
          if (!(sector.ranks || []).includes(rank)) return i.reply({ content: "الرتبة غير موجودة في هذا القطاع.", ephemeral: true });
          const guildMember = await i.guild.members.fetch(target.id).catch(() => null);
          if (!guildMember) return i.reply({ content: "تعذر العثور على العضو.", ephemeral: true });
          const role = rankRole(i.guild, rank);
          if (!role) return i.reply({ content: "أنشئ رتبة Discord أولًا باستخدام /military role-create.", ephemeral: true });
          if (role.position >= i.guild.members.me.roles.highest.position) return i.reply({ content: "رتبة البوت يجب أن تكون أعلى من رتبة القطاع.", ephemeral: true });
          if (action === "role-assign") await syncRankRole(guildMember, name, rank);
          else await guildMember.roles.remove(role, "NIGHT CITY RP military rank removal");
          saveDatabase();
          return i.reply({ content: action === "role-assign" ? "تم منح رتبة **" + rank + "** إلى " + target + "." : "تمت إزالة رتبة **" + rank + "** من " + target + ".", ephemeral: true });
        }
        return i.reply({ content: "هذا الأمر العسكري غير معروف.", ephemeral: true });
      }
      if (["town", "trips", "hospital", "police"].includes(i.commandName)) {
        const rawAction = i.options.getSubcommand();
        const aliases = {
          trips: { start: "trip-start", end: "trip-end", hurricane: "trip-hurricane", list: "trip-list" },
          hospital: { "medic-role": "medic-role", revive: "revive" },
          police: { "storage-list": "storage-list", "storage-role": "storage-role", "storage-add": "storage-add", "storage-remove": "storage-remove" }
        };
        const action = aliases[i.commandName]?.[rawAction] || rawAction;
        const allowed = {
          trips: ["trip-start", "trip-end", "trip-hurricane", "trip-list"],
          hospital: ["medic-role", "revive"],
          police: ["storage-list", "storage-role", "storage-add", "storage-remove"]
        };
        if (i.commandName !== "town" && !allowed[i.commandName].includes(action)) {
          return i.reply({ content: "هذا الخيار غير متاح ضمن هذه اللوحة.", ephemeral: true });
        }
        const rp = db.rpSystems ||= { serverStatus: "متاح", trips: {}, inventories: {}, storage: {}, cars: {}, shop: {}, phones: {} };
        rp.trips ||= {}; rp.inventories ||= {}; rp.storage ||= {}; rp.cars ||= {}; rp.shop ||= {}; rp.phones ||= {};
        const denyUnsafe = value => /\b(gun|weapon|firearm|drug|cannabis|cocaine|heroin|ammo|explosive)\b|سلاح|أسلحة|مخدر|حشيش|ذخيرة|متفجر/i.test(value);
        const member = action.startsWith("inventory") ? (i.options.getUser("member") || i.user) : i.options.getUser("member");
        if (action === "status") return i.reply({ embeds: [makeEmbed("حالة سيرفر NIGHT CITY RP", rp.serverStatus || "متاح")], ephemeral: true });
        if (action === "status-set") {
          if (!isAdmin(i)) return i.reply({ content: "تحديث حالة السيرفر للإدارة فقط.", ephemeral: true });
          rp.serverStatus = i.options.getString("text", true).trim(); saveDatabase();
          return i.reply({ content: "تم تحديث حالة السيرفر.", ephemeral: true });
        }
        if (action === "trip-start") {
          if (!isAdmin(i)) return i.reply({ content: "إدارة الرحلات للإدارة فقط.", ephemeral: true });
          if (rp.trips[i.guild.id]?.active) return i.reply({ content: "توجد رحلة نشطة بالفعل. أنهها أولًا.", ephemeral: true });
          rp.trips[i.guild.id] = { active: true, owner: i.options.getString("owner", true), assistant: i.options.getString("assistant") || "غير محدد", time: i.options.getString("time", true), news: i.options.getString("news") || "لا توجد أخبار", startedBy: i.user.id, startedAt: new Date().toISOString() };
          saveDatabase();
          return i.reply({ embeds: [makeEmbed("╭・✈️・رحلات NIGHT CITY RP・╮", "**صاحب الرحلة:** " + rp.trips[i.guild.id].owner + "\n**المساعد:** " + rp.trips[i.guild.id].assistant + "\n**الوقت:** " + rp.trips[i.guild.id].time + "\n**أخبار الرحلة:** " + rp.trips[i.guild.id].news)] });
        }
        if (action === "trip-hurricane") {
          if (!isAdmin(i)) return i.reply({ content: "تجديد الرحلات للإدارة فقط.", ephemeral: true });
          const previous = rp.trips[i.guild.id];
          if (previous?.active) { previous.active = false; previous.endedAt = new Date().toISOString(); }
          rp.trips[i.guild.id] = { active: true, owner: i.options.getString("owner", true), assistant: i.options.getString("assistant") || "غير محدد", time: i.options.getString("time", true), news: i.options.getString("news") || "لا توجد أخبار", startedBy: i.user.id, startedAt: new Date().toISOString(), renewedAfterHurricane: true };
          saveDatabase();
          return i.reply({ embeds: [makeEmbed("🌪️ تم تجديد الرحلة", "تم إنهاء الرحلة السابقة وبدء رحلة جديدة.\n**صاحب الرحلة:** " + rp.trips[i.guild.id].owner + "\n**المساعد:** " + rp.trips[i.guild.id].assistant + "\n**الوقت:** " + rp.trips[i.guild.id].time + "\n**الأخبار:** " + rp.trips[i.guild.id].news)] });
        }
        if (action === "trip-list") {
          const trip = rp.trips[i.guild.id];
          if (!trip?.active) return i.reply({ content: "لا توجد رحلة نشطة حاليًا.", ephemeral: true });
          return i.reply({ embeds: [makeEmbed("الرحلة الحالية", "**صاحب الرحلة:** " + trip.owner + "\n**المساعد:** " + trip.assistant + "\n**الوقت:** " + trip.time + "\n**الأخبار:** " + trip.news)] });
        }
        if (action === "trip-end") {
          if (!isAdmin(i)) return i.reply({ content: "إنهاء الرحلات للإدارة فقط.", ephemeral: true });
          if (!rp.trips[i.guild.id]?.active) return i.reply({ content: "لا توجد رحلة نشطة.", ephemeral: true });
          rp.trips[i.guild.id].active = false; rp.trips[i.guild.id].endedAt = new Date().toISOString(); saveDatabase();
          return i.reply("تم إنهاء الرحلة. يمكنك بدء رحلة جديدة متى رغبت.");
        }
        if (action === "inventory") {
          const rows = rp.inventories[member.id] || [];
          return i.reply({ embeds: [makeEmbed("حقيبة " + member.username, rows.length ? rows.map(x => "• " + x.name + " × " + x.quantity).join("\n") : "الحقيبة فارغة.")], ephemeral: true });
        }
        if (action === "inventory-add" || action === "inventory-remove") {
          if (!isAdmin(i)) return i.reply({ content: "إدارة الحقائب للإدارة فقط.", ephemeral: true });
          const item = i.options.getString("item", true).trim(), quantity = i.options.getInteger("quantity", true);
          if (denyUnsafe(item)) return i.reply({ content: "هذا النوع من الأغراض غير متاح في نظام المستودع والحقيبة.", ephemeral: true });
          const rows = rp.inventories[member.id] ||= [];
          const existing = rows.find(x => x.name.toLowerCase() === item.toLowerCase());
          if (action === "inventory-add") {
            if (existing) existing.quantity += quantity; else rows.push({ name: item, quantity });
          } else {
            if (!existing || existing.quantity < quantity) return i.reply({ content: "الكمية غير متوفرة في الحقيبة.", ephemeral: true });
            existing.quantity -= quantity;
            if (!existing.quantity) rp.inventories[member.id] = rows.filter(x => x !== existing);
          }
          saveDatabase();
          return i.reply({ content: action === "inventory-add" ? "تمت إضافة الغرض إلى الحقيبة." : "تم حذف الكمية من الحقيبة.", ephemeral: true });
        }
        if (action === "storage-role") {
          if (!isAdmin(i)) return i.reply({ content: "تحديد صلاحية المستودع للإدارة فقط.", ephemeral: true });
          rp.storageRoleId = i.options.getRole("role", true).id; saveDatabase();
          return i.reply({ content: "تم تحديد رتبة الوصول إلى مستودع الشرطة.", ephemeral: true });
        }
        if (action === "storage-list") {
          if (rp.storageRoleId && !isAdmin(i) && !i.member.roles.cache.has(rp.storageRoleId)) return i.reply({ content: "عرض مستودع الشرطة مخصص للرتبة المحددة.", ephemeral: true });
          const rows = Object.entries(rp.storage);
          return i.reply({ embeds: [makeEmbed("مستودع مستلزمات الشرطة", rows.length ? rows.map(([name, quantity]) => "• " + name + " × " + quantity).join("\n") : "المستودع فارغ.")], ephemeral: true });
        }
        if (action === "storage-add" || action === "storage-remove") {
          if (!isAdmin(i)) return i.reply({ content: "إدارة المستودع للإدارة فقط.", ephemeral: true });
          const item = i.options.getString("item", true).trim(), quantity = i.options.getInteger("quantity", true);
          if (denyUnsafe(item)) return i.reply({ content: "يسمح هنا بالمستلزمات غير المؤذية فقط.", ephemeral: true });
          const current = Number(rp.storage[item] || 0);
          if (action === "storage-remove" && current < quantity) return i.reply({ content: "الكمية غير متوفرة في المستودع.", ephemeral: true });
          rp.storage[item] = action === "storage-add" ? current + quantity : current - quantity;
          if (!rp.storage[item]) delete rp.storage[item];
          saveDatabase();
          return i.reply({ content: "تم تحديث المستودع.", ephemeral: true });
        }
        if (action === "medic-role") {
          if (!isAdmin(i)) return i.reply({ content: "تحديد رتبة المسعفين للإدارة فقط.", ephemeral: true });
          rp.medicRoleId = i.options.getRole("role", true).id; saveDatabase();
          return i.reply({ content: "تم تحديد رتبة المسعفين.", ephemeral: true });
        }
        if (action === "revive") {
          const medicRoleId = rp.medicRoleId;
          if (!isAdmin(i) && !(medicRoleId && i.member.roles.cache.has(medicRoleId))) return i.reply({ content: "أمر الإنعاش التمثيلي للمسعفين فقط.", ephemeral: true });
          const target = i.options.getUser("member", true);
          return i.reply({ embeds: [makeEmbed("تم تسجيل إنعاش تمثيلي", "تم تسجيل خدمة الإنعاش للعضو " + target + " بواسطة " + i.user + ".")] });
        }
        if (action === "phone-set") {
          const status = i.options.getString("status", true).trim();
          rp.phones[i.user.id] = { status, updatedAt: new Date().toISOString() }; saveDatabase();
          return i.reply({ content: "تم تحديث حالة حسابك في الجوال.", ephemeral: true });
        }
        if (action === "phone-message") {
          const target = i.options.getUser("member", true), body = i.options.getString("text", true).trim();
          if (target.bot || target.id === i.user.id) return i.reply({ content: "اختر عضوًا آخر لاستلام الرسالة.", ephemeral: true });
          await target.send({ embeds: [makeEmbed("رسالة جوال NIGHT CITY RP", "**من:** " + i.user.username + "\n\n" + body)] }).catch(() => null);
          return i.reply({ content: "إذا كانت الرسائل الخاصة متاحة لدى المستلم، فقد أُرسلت إليه.", ephemeral: true });
        }
        if (action === "car-add") {
          if (!isAdmin(i)) return i.reply({ content: "تسجيل المركبات للإدارة فقط.", ephemeral: true });
          const target = i.options.getUser("member", true), vehicle = i.options.getString("vehicle", true).trim();
          const rows = rp.cars[target.id] ||= [];
          rows.push({ vehicle, addedBy: i.user.id, addedAt: new Date().toISOString() }); saveDatabase();
          return i.reply({ content: "تم تسجيل المركبة للعضو " + target + ".", ephemeral: true });
        }
        if (action === "car-list") {
          const target = i.options.getUser("member") || i.user;
          const rows = rp.cars[target.id] || [];
          return i.reply({ embeds: [makeEmbed("مركبات " + target.username, rows.length ? rows.map((x,n) => (n+1) + ". " + x.vehicle).join("\n") : "لا توجد مركبات مسجلة.")], ephemeral: true });
        }
        if (action === "shop-add") {
          if (!isAdmin(i)) return i.reply({ content: "إدارة المتجر للإدارة فقط.", ephemeral: true });
          const item = i.options.getString("item", true).trim(), price = i.options.getInteger("price", true), stock = i.options.getInteger("stock", true);
          if (denyUnsafe(item)) return i.reply({ content: "هذا المنتج غير متاح في المتجر.", ephemeral: true });
          rp.shop[item] = { price, stock }; saveDatabase();
          return i.reply({ content: "تمت إضافة المنتج إلى المتجر.", ephemeral: true });
        }
        if (action === "shop-list") {
          const rows = Object.entries(rp.shop);
          return i.reply({ embeds: [makeEmbed("متجر NIGHT CITY RP", rows.length ? rows.map(([name,x]) => "• " + name + " — السعر: " + x.price + " — المتوفر: " + x.stock).join("\n") : "لا توجد منتجات حاليًا.")], ephemeral: true });
        }
        if (action === "shop-buy") {
          const item = i.options.getString("item", true).trim(), quantity = i.options.getInteger("quantity", true), product = rp.shop[item];
          if (!product || product.stock < quantity) return i.reply({ content: "المنتج غير موجود أو الكمية غير متوفرة.", ephemeral: true });
          const total = product.price * quantity;
          await ensureBankAccount(i.guild.id, i.user.id);
          await supabaseRequest("rpc/adjust_bank_balance", "POST", { p_guild_id: i.guild.id, p_actor_id: i.user.id, p_target_id: i.user.id, p_amount: total, p_action: "deduct" });
          product.stock -= quantity;
          const bag = rp.inventories[i.user.id] ||= [], existing = bag.find(x => x.name === item);
          if (existing) existing.quantity += quantity; else bag.push({ name: item, quantity });
          saveDatabase();
          return i.reply({ content: "تم الشراء بنجاح. الإجمالي: " + total.toLocaleString("en-US") + ".", ephemeral: true });
        }
      if (i.commandName === "town" && ["social","darkchat"].includes(i.options.getSubcommand())) {
        const action = i.options.getSubcommand(), mode = i.options.getString("action", true), textBody = (i.options.getString("text") || "").trim();
        const rp = db.rpSystems ||= {}; rp.socialFeed ||= []; rp.darkChatFeed ||= [];
        if (mode === "post") {
          if (!textBody) return i.reply({ content: "اكتب محتوى المنشور أولًا.", ephemeral: true });
          if (action === "darkchat" && /<@|@everyone|@here/i.test(textBody)) return i.reply({ content: "لا يسمح بالمنشن داخل الرسائل المجهولة.", ephemeral: true });
          const feed = action === "social" ? rp.socialFeed : rp.darkChatFeed;
          feed.push({ userId: i.user.id, text: textBody, createdAt: new Date().toISOString() });
          if (feed.length > 100) feed.splice(0, feed.length - 100);
          saveDatabase();
          return i.reply({ content: action === "social" ? "تم نشر منشورك." : "تم نشر رسالتك دون إظهار اسمك في واجهة Dark Chat.", ephemeral: true });
        }
        const feed = action === "social" ? rp.socialFeed : rp.darkChatFeed;
        const posts = feed.slice(-10).reverse();
        const body = posts.length ? posts.map((x,n) => (n+1) + ". " + (action === "social" ? "<@" + x.userId + ">" : "**مجهول**") + ": " + x.text).join("\n\n") : "لا توجد منشورات حاليًا.";
        return i.reply({ embeds: [makeEmbed(action === "social" ? "منصة NIGHT CITY RP" : "Dark Chat", body)], ephemeral: true });
      }
      }

      if (i.commandName === "manufacturing") {
        const action = i.options.getSubcommand();
        const manufacturing = db.manufacturing ||= { recipes: {}, queue: {} };
        manufacturing.recipes ||= {};
        manufacturing.queue ||= {};
        const clean = value => String(value || "").trim();
        if (action === "recipe-add") {
          if (!isAdmin(i)) return i.reply({ content: "إضافة وصفات التصنيع للإدارة فقط.", ephemeral: true });
          const name = clean(i.options.getString("name", true));
          const material = clean(i.options.getString("material", true));
          const output = clean(i.options.getString("output", true));
          if (denyUnsafe(name) || denyUnsafe(material) || denyUnsafe(output)) {
            return i.reply({ content: "هذه الوصفة تحتوي على مواد غير متاحة في نظام التصنيع.", ephemeral: true });
          }
          if (manufacturing.recipes[name]) return i.reply({ content: "اسم الوصفة مستخدم بالفعل.", ephemeral: true });
          manufacturing.recipes[name] = {
            name, material, materialQuantity: i.options.getInteger("material-quantity", true),
            output, outputQuantity: i.options.getInteger("output-quantity", true),
            createdBy: i.user.id, createdAt: new Date().toISOString()
          };
          saveDatabase();
          return i.reply({ content: "تمت إضافة وصفة **" + name + "** بنجاح.", ephemeral: true });
        }
        if (action === "recipe-list") {
          const recipes = Object.values(manufacturing.recipes);
          const body = recipes.length ? recipes.map(x => "**" + x.name + "**\nالمادة: " + x.material + " × " + x.materialQuantity + "\nالناتج: " + x.output + " × " + x.outputQuantity).join("\n\n") : "لا توجد وصفات تصنيع بعد.";
          return i.reply({ embeds: [makeEmbed("وصفات تصنيع NIGHT CITY RP", body)], ephemeral: true });
        }
        if (action === "produce") {
          const name = clean(i.options.getString("recipe", true));
          const batches = i.options.getInteger("batches", true);
          const recipe = manufacturing.recipes[name];
          if (!recipe) return i.reply({ content: "الوصفة غير موجودة. استخدم /manufacturing recipe-list.", ephemeral: true });
          const inventory = (db.rpSystems ||= {}).inventories ||= {};
          const bag = inventory[i.user.id] ||= [];
          const material = bag.find(x => x.name.toLowerCase() === recipe.material.toLowerCase());
          const needed = recipe.materialQuantity * batches;
          if (!material || material.quantity < needed) return i.reply({ content: "المواد غير كافية. تحتاج إلى **" + needed + "** من " + recipe.material + ".", ephemeral: true });
          material.quantity -= needed;
          if (material.quantity === 0) inventory[i.user.id] = bag.filter(x => x !== material);
          const queue = manufacturing.queue[i.user.id] ||= [];
          const queued = queue.find(x => x.recipe === name);
          const quantity = recipe.outputQuantity * batches;
          if (queued) queued.quantity += quantity;
          else queue.push({ recipe: name, output: recipe.output, quantity });
          saveDatabase();
          return i.reply({ content: "اكتمل التصنيع. أُضيف **" + quantity + "** من **" + recipe.output + "** إلى قائمة الاستلام. استخدم /manufacturing collect.", ephemeral: true });
        }
        if (action === "collect") {
          const name = clean(i.options.getString("recipe", true));
          const queue = manufacturing.queue[i.user.id] ||= [];
          const ready = queue.find(x => x.recipe === name);
          if (!ready || ready.quantity < 1) return i.reply({ content: "لا توجد منتجات جاهزة للاستلام لهذه الوصفة.", ephemeral: true });
          const inventory = (db.rpSystems ||= {}).inventories ||= {};
          const bag = inventory[i.user.id] ||= [];
          const existing = bag.find(x => x.name.toLowerCase() === ready.output.toLowerCase());
          if (existing) existing.quantity += ready.quantity;
          else bag.push({ name: ready.output, quantity: ready.quantity });
          const collected = ready.quantity, output = ready.output;
          manufacturing.queue[i.user.id] = queue.filter(x => x !== ready);
          saveDatabase();
          return i.reply({ content: "استلمت **" + collected + "** من **" + output + "** وأُضيفت إلى حقيبتك.", ephemeral: true });
        }
      }
      if (i.commandName === "resources") {
        const action = i.options.getSubcommand();
        db.resourceSites ||= {}; db.resourceCooldowns ||= {};
        if (action === "site-add") {
          if (!isAdmin(i)) return i.reply({ content: "إضافة مواقع الموارد للإدارة فقط.", ephemeral: true });
          const name = i.options.getString("name", true).trim(), material = i.options.getString("material", true);
          if (db.resourceSites[name]) return i.reply({ content: "الموقع موجود مسبقًا.", ephemeral: true });
          db.resourceSites[name] = { name, material, createdBy: i.user.id, createdAt: new Date().toISOString() }; saveDatabase();
          return i.reply({ content: "تمت إضافة موقع جمع **" + material + "** باسم **" + name + "**.", ephemeral: true });
        }
        if (action === "site-list") {
          const rows = Object.values(db.resourceSites);
          return i.reply({ embeds: [makeEmbed("مواقع جمع الموارد", rows.length ? rows.map(x => "• **" + x.name + "** — المورد: " + x.material).join("\n") : "لا توجد مواقع مضافة.")], ephemeral: true });
        }
        if (action === "site-remove") {
          if (!isAdmin(i)) return i.reply({ content: "حذف مواقع الموارد للإدارة فقط.", ephemeral: true });
          const name = i.options.getString("name", true).trim();
          if (!db.resourceSites[name]) return i.reply({ content: "الموقع غير موجود.", ephemeral: true });
          delete db.resourceSites[name]; saveDatabase();
          return i.reply({ content: "تم حذف الموقع.", ephemeral: true });
        }
        const name = i.options.getString("site", true).trim(), site = db.resourceSites[name];
        if (!site) return i.reply({ content: "الموقع غير موجود. استخدم /resources site-list.", ephemeral: true });
        const key = i.guild.id + ":" + i.user.id, now = Date.now(), last = Number(db.resourceCooldowns[key] || 0);
        if (now - last < 30000) return i.reply({ content: "انتظر " + Math.ceil((30000 - (now - last)) / 1000) + " ثانية قبل جمع مورد آخر.", ephemeral: true });
        const bag = (db.rpSystems ||= {}).inventories ||= {};
        const items = bag[i.user.id] ||= [], existing = items.find(x => x.name === site.material);
        if (existing) existing.quantity += 1; else items.push({ name: site.material, quantity: 1 });
        db.resourceCooldowns[key] = now; saveDatabase();
        return i.reply({ content: "جمعت وحدة واحدة من **" + site.material + "** في موقع **" + site.name + "** وأضيفت إلى حقيبتك.", ephemeral: true });
      }
      if (i.commandName === "employment" || (i.commandName === "jobs" && ["apply", "applications", "review"].includes(i.options.getSubcommand()))) {
        const rawAction = i.options.getSubcommand();
        const action = rawAction === "applications" ? "list" : rawAction;
        db.applications ||= {}; db.sectors ||= {};
        if (action === "apply") {
          const sectorName = i.options.getString("sector", true).trim(), jobName = i.options.getString("job", true).trim();
          const sector = db.sectors[sectorName], job = sector?.jobs?.[jobName];
          if (!job) return i.reply({ content: "القطاع أو الوظيفة غير موجودة. تحقق من الأسماء في /sector list.", ephemeral: true });
          const pending = Object.values(db.applications).find(x => x.guildId === i.guild.id && x.userId === i.user.id && x.sector === sectorName && x.job === jobName && x.status === "pending");
          if (pending) return i.reply({ content: "لديك طلب قيد المراجعة لهذه الوظيفة بالفعل: " + pending.id, ephemeral: true });
          const id = "APP-" + Date.now().toString(36).toUpperCase();
          const application = db.applications[id] = { id, guildId: i.guild.id, userId: i.user.id, sector: sectorName, job: jobName, note: i.options.getString("note") || "لم يضف ملاحظة", status: "pending", createdAt: new Date().toISOString() };
          saveDatabase();
          const reviewChannel = db.config?.applicationsChannelId ? await i.guild.channels.fetch(db.config.applicationsChannelId).catch(() => null) : null;
          if (reviewChannel) {
            const row = new ActionRowBuilder().addComponents(
              button("jobapp_accept_" + id, "قبول الطلب", ButtonStyle.Success, "✅"),
              button("jobapp_reject_" + id, "رفض الطلب", ButtonStyle.Danger, "✖️")
            );
            const posted = await reviewChannel.send({
              embeds: [makeEmbed("طلب توظيف جديد | " + id,
                "**المتقدم:** " + i.user + "\n**القطاع:** " + sectorName + "\n**الوظيفة:** " + jobName + "\n**النبذة:**\n" + application.note)],
              components: [row]
            });
            application.reviewChannelId = reviewChannel.id;
            application.reviewMessageId = posted.id;
            saveDatabase();
          }
          return i.reply({ content: "تم استلام طلبك وحفظه. رقم الطلب: **" + id + "**" + (reviewChannel ? " وتم إرساله إلى لوحة مراجعة مسؤولي القطاع." : " وسيظهر في /jobs applications بعد إعداد /setup."), ephemeral: true });
        }
        if (action === "list") {
          const rows = Object.values(db.applications).filter(x => x.guildId === i.guild.id && x.status === "pending" &&
            (isAdmin(i) || (db.sectors[x.sector]?.managerIds || []).includes(i.user.id) || (db.sectors[x.sector]?.jobs?.[x.job]?.managerIds || []).includes(i.user.id)));
          const chunks = [];
          for (let n = 0; n < rows.length; n += 20) {
            const body = rows.slice(n, n + 20).map(x => "**" + x.id + "** — <@" + x.userId + "> — " + x.sector + " / " + x.job + " — " + (x.createdAt || "").slice(0, 10)).join("\n");
            chunks.push(makeEmbed("طلبات التوظيف المعلقة (" + (n + 1) + "–" + Math.min(n + 20, rows.length) + " من " + rows.length + ")", body));
          }
          if (!chunks.length) chunks.push(makeEmbed("طلبات التوظيف المعلقة", "لا توجد طلبات معلقة ضمن صلاحياتك."));
          return i.reply({ embeds: chunks.slice(0, 10), ephemeral: true });
        }
        const id = i.options.getString("id", true).trim(), application = db.applications[id];
        if (!application || application.guildId !== i.guild.id) return i.reply({ content: "رقم الطلب غير موجود.", ephemeral: true });
        const sector = db.sectors[application.sector];
        const job = sector?.jobs?.[application.job];
        const allowed = isAdmin(i) || (sector?.managerIds || []).includes(i.user.id) || (job?.managerIds || []).includes(i.user.id);
        if (!allowed) return i.reply({ content: "هذا الطلب مخصص لمسؤولي القطاع أو الوظيفة.", ephemeral: true });
        if (application.status !== "pending") return i.reply({ content: "تمت معالجة هذا الطلب مسبقًا.", ephemeral: true });
        const decision = i.options.getString("decision", true);
        const applicant = await i.guild.members.fetch(application.userId).catch(() => null);
        if (decision === "approved" && job?.roleId) {
          const role = await i.guild.roles.fetch(job.roleId).catch(() => null);
          if (!applicant || !role) return i.reply({ content: "تعذر منح رتبة الوظيفة؛ تأكد من وجود العضو والرتبة المرتبطة.", ephemeral: true });
          if (role.position >= i.guild.members.me.roles.highest.position) return i.reply({ content: "رتبة البوت يجب أن تكون أعلى من رتبة الوظيفة.", ephemeral: true });
          await applicant.roles.add(role, "NIGHT CITY RP job application approved");
        }
        application.status = decision;
        application.reviewedBy = i.user.id; application.reviewedAt = new Date().toISOString(); saveDatabase();
        if (applicant) await applicant.send(decision === "approved" ? "تم قبول طلب توظيفك في NIGHT CITY RP: " + application.sector + " / " + application.job : "تم رفض طلب توظيفك في NIGHT CITY RP: " + application.sector + " / " + application.job).catch(() => {});
        const logChannel = db.config?.logsChannelId ? await i.guild.channels.fetch(db.config.logsChannelId).catch(() => null) : null;
        if (logChannel) await logChannel.send({ embeds: [makeEmbed("قرار طلب توظيف", "**الطلب:** " + id + "\n**المتقدم:** <@" + application.userId + ">\n**القطاع:** " + application.sector + "\n**الوظيفة:** " + application.job + "\n**القرار:** " + (decision === "approved" ? "قبول" : "رفض") + "\n**المراجع:** " + i.user)] }).catch(() => {});
        return i.reply({ content: "تم " + (application.status === "approved" ? "قبول" : "رفض") + " الطلب **" + id + "**.", ephemeral: true });
      }
      if (i.commandName === "property") {
        const action = i.options.getSubcommand();
        db.properties ||= {};
        if (action === "add") {
          if (!isAdmin(i)) return i.reply({ content: "إضافة العقارات للإدارة فقط.", ephemeral: true });
          const name = i.options.getString("name", true).trim(), type = i.options.getString("type", true), price = i.options.getInteger("price", true);
          if (db.properties[name]) return i.reply({ content: "هذا العقار موجود مسبقًا.", ephemeral: true });
          db.properties[name] = { name, type, price, ownerId: null, addedBy: i.user.id, createdAt: new Date().toISOString() }; saveDatabase();
          return i.reply({ content: "تمت إضافة العقار **" + name + "** إلى قائمة الشراء.", ephemeral: true });
        }
        if (action === "list" || action === "my") {
          const rows = Object.values(db.properties).filter(x => action !== "my" || x.ownerId === i.user.id);
          const body = rows.length ? rows.slice(0, 20).map(x => "**" + x.name + "** — " + (x.type === "home" ? "منزل" : "مقر") + " — " + Number(x.price).toLocaleString("en-US") + (x.ownerId ? " — المالك: <@" + x.ownerId + ">" : " — متاح للشراء")).join("\n") : "لا توجد عقارات في القائمة.";
          return i.reply({ embeds: [makeEmbed(action === "my" ? "ممتلكاتي" : "المنازل والمقرات", body)], ephemeral: true });
        }
        const name = i.options.getString("name", true).trim(), property = db.properties[name];
        if (!property) return i.reply({ content: "العقار غير موجود. استخدم /property list.", ephemeral: true });
        if (property.ownerId) return i.reply({ content: "هذا العقار مملوك بالفعل.", ephemeral: true });
        await ensureBankAccount(i.guild.id, i.user.id);
        await supabaseRequest("rpc/adjust_bank_balance", "POST", { p_guild_id: i.guild.id, p_actor_id: i.user.id, p_target_id: i.user.id, p_amount: property.price, p_action: "deduct" });
        property.ownerId = i.user.id; property.purchasedAt = new Date().toISOString(); saveDatabase();
        return i.reply({ content: "تم شراء **" + property.name + "** بنجاح مقابل " + Number(property.price).toLocaleString("en-US") + ".", ephemeral: true });
      }
      if (!isAdmin(i) && i.commandName !== "military") return i.reply({ content: "هذا الأمر للإدارة فقط.", ephemeral: true });
      if (i.commandName === "activate") {
        const member = await i.guild.members.fetch(i.options.getUser("member", true).id);
        const role = i.options.getRole("role", true);
        if (role.position >= i.guild.members.me.roles.highest.position) return i.reply({ content: "رتبة البوت يجب أن تكون أعلى من الرتبة المطلوب منحها.", ephemeral: true });
        await member.roles.add(role, "NIGHT CITY RP activation");
        await i.reply({ content: "تم تفعيل " + member + " ومنحه رتبة " + role + ".", ephemeral: true });
        return;
      }
      if (i.commandName === "military") {
        const action = i.options.getSubcommand();
        const military = db.military ||= { sectors: {}, members: {} };
        military.sectors ||= {}; military.members ||= {};
        for (const name of ["SSF", "SWAT", "MTF", "CIA", "AIR"]) military.sectors[name] ||= { ranks: [], managerIds: [] };
        const canManageSector = name => isAdmin(i) || (military.sectors[name]?.managerIds || []).includes(i.user.id);
        const sectorName = i.options.getString("sector") || "";
        if (action === "sector-add") {
          if (!isAdmin(i)) return i.reply({ content: "إضافة القطاعات للإدارة العليا فقط.", ephemeral: true });
          const name = i.options.getString("name", true).trim();
          if (!name || name.length > 40) return i.reply({ content: "اسم القطاع غير صالح.", ephemeral: true });
          if (military.sectors[name]) return i.reply({ content: "القطاع موجود مسبقًا.", ephemeral: true });
          military.sectors[name] = { ranks: [], managerIds: [] }; saveDatabase();
          return i.reply({ content: "تمت إضافة القطاع **" + name + "**. لم يتم تعيين أي عضو فيه تلقائيًا.", ephemeral: true });
        }
        const sector = military.sectors[sectorName];
        if (action !== "login" && !sector) return i.reply({ content: "القطاع غير موجود. القطاعات المتاحة: " + Object.keys(military.sectors).join("، "), ephemeral: true });
        if (action === "role-create" || action === "role-assign" || action === "role-remove") {
          const targetSectorName = i.options.getString("sector", true), targetSector = military.sectors[targetSectorName];
          if (!targetSector) return i.reply({ content: "القطاع غير موجود.", ephemeral: true });
          if (!canManageSector(targetSectorName)) return i.reply({ content: "إدارة رتب Discord متاحة لمسؤول القطاع أو الإدارة.", ephemeral: true });
          const rankName = i.options.getString("rank", true);
          if (!(targetSector.ranks || []).includes(rankName)) return i.reply({ content: "الرتبة غير موجودة في قائمة القطاع. أضفها أولًا بأمر /military rank-add.", ephemeral: true });
          let role = i.guild.roles.cache.find(r => r.name === rankName);
          if (action === "role-create") {
            if (!role) role = await i.guild.roles.create({ name: rankName, color: targetSector.color || (targetSectorName === "CIA" ? 0x111111 : 0x3498DB), reason: "NIGHT CITY RP sector rank" });
            else if (role.editable) await role.setColor(targetSector.color || (targetSectorName === "CIA" ? 0x111111 : 0x3498DB));
            if (targetSectorName === "CIA" && rankName === targetSector.ranks[0]) {
              db.sectors ||= {};
              db.sectors.CIA ||= { jobs: {}, managerIds: [] };
              db.sectors.CIA.jobs ||= {};
              db.sectors.CIA.jobs["وكالة الاستخبارات المركزية"] ||= { ranks: [...targetSector.ranks], managerIds: [] };
              db.sectors.CIA.jobs["وكالة الاستخبارات المركزية"].roleId = role.id;
              saveDatabase();
            }
            return i.reply({ content: "تم تجهيز رتبة **" + role.name + "** بلون القطاع.", ephemeral: true });
          }
          const member = await i.guild.members.fetch(i.options.getUser("member", true).id);
          if (!role) return i.reply({ content: "أنشئ رتبة Discord أولًا باستخدام /military role-create.", ephemeral: true });
          if (role.position >= i.guild.members.me.roles.highest.position) return i.reply({ content: "رتبة البوت يجب أن تكون أعلى من رتبة القطاع.", ephemeral: true });
          if (action === "role-assign") {
            await member.roles.add(role, "NIGHT CITY RP sector rank assignment");
            return i.reply({ content: "تم منح " + member + " رتبة **" + role.name + "**.", ephemeral: true });
          }
          await member.roles.remove(role, "NIGHT CITY RP sector rank removal");
          return i.reply({ content: "تمت إزالة رتبة **" + role.name + "** من " + member + ".", ephemeral: true });
        }
        if (action === "rank-add") {
          if (!canManageSector(sectorName)) return i.reply({ content: "إضافة الرتب متاحة لمسؤول القطاع أو الإدارة.", ephemeral: true });
          const rank = i.options.getString("rank", true).trim();
          if (!rank || rank.length > 60) return i.reply({ content: "اسم الرتبة غير صالح.", ephemeral: true });
          if (sector.ranks.includes(rank)) return i.reply({ content: "الرتبة موجودة مسبقًا.", ephemeral: true });
          sector.ranks.push(rank); saveDatabase();
          return i.reply({ content: "تمت إضافة رتبة **" + rank + "** إلى **" + sectorName + "**.", ephemeral: true });
        }
        if (action === "manager-set") {
          if (!isAdmin(i)) return i.reply({ content: "تعيين مسؤولي القطاعات للإدارة العليا فقط.", ephemeral: true });
          const user = i.options.getUser("member", true);
          if (!sector.managerIds.includes(user.id)) sector.managerIds.push(user.id);
          if (sectorName === "CIA") {
            db.sectors ||= {};
            db.sectors.CIA ||= { jobs: {}, managerIds: [] };
            db.sectors.CIA.managerIds ||= [];
            if (!db.sectors.CIA.managerIds.includes(user.id)) db.sectors.CIA.managerIds.push(user.id);
          }
          await grantApplicationReviewAccess(i.guild, user.id);
          saveDatabase();
          return i.reply({ content: "تم تعيين " + user + " مسؤولًا عن قطاع **" + sectorName + "** وربط صلاحياته بمراجعة الطلبات.", ephemeral: true });
        }
        if (action === "list") {
          if (!canManageSector(sectorName)) return i.reply({ content: "لا تملك صلاحية عرض سجلات هذا القطاع.", ephemeral: true });
          const people = Object.entries(military.members).filter(([, m]) => m.sector === sectorName);
          const body = people.length ? people.map(([id, m]) => "<@" + id + "> — " + m.rank + " — " + (m.unit || "دون يونت")).join("\n") : "لا يوجد أفراد مسجلون في هذا القطاع.";
          return i.reply({ embeds: [makeEmbed("أفراد قطاع " + sectorName, body)], ephemeral: true });
        }
        if (action === "hire" || action === "promote" || action === "demote" || action === "unit" || action === "remove") {
          const member = i.options.getUser("member", true);
          const existing = military.members[member.id];
          const targetSector = action === "hire" ? sectorName : (existing?.sector || sectorName);
          if (!canManageSector(targetSector)) return i.reply({ content: "لا تملك صلاحية إدارة القطاع المحدد.", ephemeral: true });
          if (action === "hire") {
            const rank = i.options.getString("rank", true);
            if (sector.ranks.length && !sector.ranks.includes(rank)) return i.reply({ content: "هذه الرتبة غير مسجلة في القطاع. أضفها أولًا بأمر rank-add.", ephemeral: true });
            military.members[member.id] = { sector: sectorName, rank, unit: i.options.getString("unit") || "غير محدد", status: "على رأس العمل", joinedAt: new Date().toISOString(), updatedBy: i.user.id };
            saveDatabase();
            return i.reply({ content: "تم توظيف " + member + " في **" + sectorName + "** برتبة **" + rank + "**.", ephemeral: true });
          }
          if (!existing) return i.reply({ content: "هذا العضو غير مسجل عسكريًا.", ephemeral: true });
          if (action === "remove") { delete military.members[member.id]; saveDatabase(); return i.reply({ content: "تم إنهاء تسجيل " + member + " العسكري.", ephemeral: true }); }
          if (action === "unit") existing.unit = i.options.getString("unit", true);
          else {
            const rank = i.options.getString("rank", true);
            const currentSector = military.sectors[existing.sector];
            if (currentSector?.ranks?.length && !currentSector.ranks.includes(rank)) return i.reply({ content: "الرتبة غير مسجلة في قطاعه.", ephemeral: true });
            existing.rank = rank;
          }
          existing.updatedBy = i.user.id; existing.updatedAt = new Date().toISOString(); saveDatabase();
          return i.reply({ content: "تم تحديث سجل " + member + " بنجاح.", ephemeral: true });
        }
      }
      if (i.commandName === "set-channel") {
        const system = i.options.getString("system", true);
        const channel = i.options.getChannel("channel", true);
        const categorySystems = ["ticketCategory", "complaintCategory"];
        if (categorySystems.includes(system) && channel.type !== ChannelType.GuildCategory) return i.reply({ content: "اختر فئة قنوات لهذا الخيار.", ephemeral: true });
        if (!categorySystems.includes(system) && channel.type !== ChannelType.GuildText) return i.reply({ content: "اختر قناة كتابية لهذا النظام.", ephemeral: true });
        const keys = { activation: "activationChannelId", review: "reviewChannelId", complaints: "complaintsChannelId", support: "supportChannelId", ticketCategory: "ticketCategoryId", complaintCategory: "complaintCategoryId", logs: "logsChannelId", laws: "lawsChannelId" };
        db.config[keys[system]] = channel.id; saveDatabase();
        return i.reply({ content: "تم ربط **" + system + "** بـ " + channel + ". لن ينشئ البوت قنوات إعداد تلقائيًا.", ephemeral: true });
      }
      if (i.commandName === "setup") { await i.deferReply({ ephemeral: true }); const result = await setupServer(i.guild); await sendPanels(i.guild); const pendingCount = await publishPendingApplications(i.guild); return i.editReply(result + " وتم نشر لوحات التفعيل والشكاوى والدعم. كما تمت مزامنة " + pendingCount + " طلب توظيف معلق إلى قناة طلبات القطاعات."); }
      if (i.commandName === "panels") { await i.deferReply({ ephemeral: true }); await sendPanels(i.guild); return i.editReply("تم إرسال لوحات الخدمات."); }
      if (i.commandName === "laws") { await i.deferReply({ ephemeral: true }); return i.editReply(lawsPanel()); }
      if (i.commandName === "publish-message") {
        const channel = i.options.getChannel("channel", true);
        const title = i.options.getString("title", true);
        const text = i.options.getString("text", true);
        const colorInput = i.options.getString("color") || "#C9A227";
        const image = i.options.getString("image");
        const video = i.options.getString("video");
        const hex = colorInput.replace(/^#/, "");
        if (!/^[0-9A-Fa-f]{6}$/.test(hex)) return i.reply({ content: "اللون غير صحيح. استخدم HEX مثل #C9A227.", ephemeral: true });
        const embed = new EmbedBuilder().setColor(parseInt(hex, 16)).setTitle(title).setDescription(text).setFooter({ text: "NIGHT CITY RP" }).setTimestamp();
        if (image) {
          if (!/^https?:\/\//i.test(image)) return i.reply({ content: "رابط الصورة يجب أن يبدأ بـ https:// أو http://", ephemeral: true });
          embed.setImage(image);
        }
        if (video && !/^https?:\/\//i.test(video)) return i.reply({ content: "رابط الفيديو يجب أن يبدأ بـ https:// أو http://", ephemeral: true });
        await channel.send({ content: video ? "🎬 " + video : undefined, embeds: [embed] });
        return i.reply({ content: "تم إرسال الرسالة إلى " + channel + ".", ephemeral: true });
      }
      if (i.commandName === "emoji-create") {
        const name = i.options.getString("name", true).toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 32);
        const image = i.options.getAttachment("image", true);
        if (!/^image\/(png|jpeg|gif|webp)$/i.test(image.contentType || "")) return i.reply({ content: "ارفع صورة PNG أو JPG أو GIF أو WEBP.", ephemeral: true });
        const emoji = await i.guild.emojis.create({ attachment: image.url, name, reason: "NIGHT CITY RP custom emoji" });
        return i.reply({ content: "تم إنشاء الإيموجي " + emoji + " بنجاح.", ephemeral: true });
      }
      if (i.commandName === "sticker-create") {
        const name = i.options.getString("name", true);
        const description = i.options.getString("description", true);
        const image = i.options.getAttachment("image", true);
        if (!/^image\/(png|apng|gif)$/i.test(image.contentType || "")) return i.reply({ content: "ارفع صورة PNG أو APNG أو GIF متوافقة مع ملصقات Discord.", ephemeral: true });
        const sticker = await i.guild.stickers.create({ file: image.url, name, description, tags: "✨" });
        return i.reply({ content: "تم إنشاء الملصق **" + sticker.name + "** بنجاح.", ephemeral: true });
      }
      if (["sector", "minidress", "jobs"].includes(i.commandName) && !["apply", "applications", "review"].includes(i.options.getSubcommand())) {
        const rawAction = i.options.getSubcommand();
        if (i.commandName === "jobs" && !["apply", "applications", "review"].includes(rawAction) && !isAdmin(i)) {
          return i.reply({ content: "إدارة القطاعات والوظائف والرتب للإدارة فقط.", ephemeral: true });
        }
        const action = i.commandName === "jobs" ? ({"sector-add":"add","job-add":"job","rank-add":"rank","manager-set":"manager","job-manager-set":"job-manager","sector-list":"list"}[rawAction] || rawAction) : rawAction;
        if (action === "list") {
          const names = Object.keys(db.sectors);
          if (!names.length) return i.reply({ content: "لا توجد قطاعات مضافة حتى الآن.", ephemeral: true });
          const lines = names.map(name => {
            const item = db.sectors[name];
            const managers = (item.managerIds || []).map(id => "<@" + id + ">").join("، ") || "لم يحدد";
            const jobs = Object.entries(item.jobs || {}).map(([job, data]) => {
              const ranks = (data.ranks || []).join("، ") || "لا توجد رتب";
              const leads = (data.managerIds || []).map(id => "<@" + id + ">").join("، ") || "لم يحدد";
              return "• **" + job + "** — الرتب: " + ranks + " — المسؤولون: " + leads;
            }).join("\n");
            return "### " + name + "\nمسؤولو القطاع: " + managers + (jobs ? "\n" + jobs : "\nلا توجد وظائف بعد.");
          });
          return i.reply({ content: lines.join("\n\n").slice(0, 1900), ephemeral: true });
        }
        const sectorName = i.options.getString("sector") || i.options.getString("name");
        if (action === "add") {
          if (db.sectors[sectorName]) return i.reply({ content: "هذا القطاع موجود مسبقًا.", ephemeral: true });
          db.sectors[sectorName] = { jobs: {}, managerIds: [] };
          saveDatabase();
          return i.reply({ content: "تمت إضافة القطاع: **" + sectorName + "**", ephemeral: true });
        }
        const sector = db.sectors[sectorName];
        if (!sector) return i.reply({ content: "القطاع غير موجود. أضفه أولًا باستخدام /sector add.", ephemeral: true });
        sector.jobs ||= {};
        if (action === "job") {
          const jobName = i.options.getString("name", true);
          if (sector.jobs[jobName]) return i.reply({ content: "الوظيفة موجودة مسبقًا في هذا القطاع.", ephemeral: true });
          sector.jobs[jobName] = { ranks: [], managerIds: [] };
          saveDatabase();
          return i.reply({ content: "تمت إضافة وظيفة **" + jobName + "** إلى قطاع **" + sectorName + "**.", ephemeral: true });
        }
        if (action === "rank") {
          const jobName = i.options.getString("job", true), rankName = i.options.getString("name", true);
          if (!sector.jobs[jobName]) return i.reply({ content: "الوظيفة غير موجودة داخل القطاع المحدد.", ephemeral: true });
          sector.jobs[jobName].ranks ||= [];
          if (sector.jobs[jobName].ranks.includes(rankName)) return i.reply({ content: "الرتبة موجودة مسبقًا.", ephemeral: true });
          sector.jobs[jobName].ranks.push(rankName);
          saveDatabase();
          return i.reply({ content: "تمت إضافة رتبة **" + rankName + "** إلى وظيفة **" + jobName + "**.", ephemeral: true });
        }
        if (action === "manager") {
          const user = i.options.getUser("user", true);
          sector.managerIds ||= [];
          if (!sector.managerIds.includes(user.id)) sector.managerIds.push(user.id);
          if (sectorName === "CIA") {
            const militaryCIA = db.military?.sectors?.CIA;
            if (militaryCIA) {
              militaryCIA.managerIds ||= [];
              if (!militaryCIA.managerIds.includes(user.id)) militaryCIA.managerIds.push(user.id);
            }
          }
          await grantApplicationReviewAccess(i.guild, user.id);
          saveDatabase();
          return i.reply({ content: "تم تعيين " + user + " مسؤولًا عن قطاع **" + sectorName + "** ومنحه صلاحية مراجعة طلبات القطاع.", ephemeral: true });
        }
        if (action === "role-set") {
          if (!isAdmin(i)) return i.reply({ content: "تحديد رتبة القبول للإدارة فقط.", ephemeral: true });
          const jobName = i.options.getString("job", true), role = i.options.getRole("role", true);
          if (!sector.jobs[jobName]) return i.reply({ content: "الوظيفة غير موجودة داخل القطاع المحدد.", ephemeral: true });
          sector.jobs[jobName].roleId = role.id;
          saveDatabase();
          return i.reply({ content: "تم ربط وظيفة **" + jobName + "** بالرتبة **" + role.name + "**؛ ستُمنح تلقائيًا عند قبول الطلب.", ephemeral: true });
        }
        if (action === "job-manager") {
          const jobName = i.options.getString("job", true), user = i.options.getUser("user", true);
          if (!sector.jobs[jobName]) return i.reply({ content: "الوظيفة غير موجودة داخل القطاع المحدد.", ephemeral: true });
          sector.jobs[jobName].managerIds ||= [];
          if (!sector.jobs[jobName].managerIds.includes(user.id)) sector.jobs[jobName].managerIds.push(user.id);
          await grantApplicationReviewAccess(i.guild, user.id);
          saveDatabase();
          return i.reply({ content: "تم تعيين " + user + " مسؤولًا عن وظيفة **" + jobName + "** في قطاع **" + sectorName + "** ومنحه صلاحية مراجعة طلباتها.", ephemeral: true });
        }
      }
    }
    if (i.isRoleSelectMenu() && i.customId.startsWith("salary_roles_")) {
      if (!isAdmin(i)) return i.reply({ content: "ربط رتب الرواتب للإدارة فقط.", ephemeral: true });
      const key = i.customId.slice("salary_roles_".length);
      const group = SALARY_GROUPS.find(x => x.key === key);
      if (!group) return i.reply({ content: "المجموعة غير معروفة.", ephemeral: true });
      const system = ensureSalarySystem(i.guild.id);
      system.groups[key].roleIds = Array.from(i.roles.keys()).filter(id => id !== i.guild.roles.everyone.id);
      const allGroupsLinked = SALARY_GROUPS.every(x => (system.groups[x.key]?.roleIds || []).length > 0);
      if (allGroupsLinked && !system.nextRunAt) system.nextRunAt = new Date(Date.now() + SALARY_INTERVAL_MS).toISOString();
      if (!allGroupsLinked) system.nextRunAt = null;
      saveDatabase();
      return i.update(salaryPanelPayload(i.guild.id));
    }

    if (i.isStringSelectMenu() && i.customId === "laws_section_select") {
      const index = Number(i.values[0]);
      const section = db.laws[index];
      if (!section) return i.reply({ content: "هذا القسم غير موجود أو تم حذفه.", ephemeral: true });
      return i.update({
        embeds: [lawEmbed(section)],
        components: [
          lawSelectRow(),
          new ActionRowBuilder().addComponents(button("laws_home", "العودة إلى مقدمة القوانين", ButtonStyle.Secondary, "↩️"))
        ]
      });
    }

    if (i.isButton()) {
      const id = i.customId;

      if (id === "nc_full_setup") {
        if (!isAdmin(i)) return i.reply({ content: "هذا الزر مخصص لإدارة السيرفر فقط.", ephemeral: true });
        await i.deferReply({ ephemeral: true });
        const result = await setupServer(i.guild);
        await sendPanels(i.guild);
        return i.editReply("👑 WELCOME BACK TO NIGHT CITY RP!\\n" + result + " تم تجهيز القنوات الأساسية ونشر لوحات التفعيل والشكاوى والدعم.");
      }

      if (id === "salary_back") return i.update(salaryPanelPayload(i.guild.id));
      if (id.startsWith("salary_roles_")) {
        if (!isAdmin(i)) return i.reply({ content: "ربط رتب الرواتب للإدارة فقط.", ephemeral: true });
        const key = id.slice("salary_roles_".length);
        const group = SALARY_GROUPS.find(x => x.key === key);
        if (!group) return i.reply({ content: "المجموعة غير معروفة.", ephemeral: true });
        const menu = new RoleSelectMenuBuilder()
          .setCustomId("salary_roles_" + key)
          .setPlaceholder("اختر كل رتب " + group.label + " التي تستحق راتبًا")
          .setMinValues(0).setMaxValues(25);
        return i.reply({ content: "اختر عدة رتب من قائمة Discord ثم اضغط إرسال. يُحسب الراتب حسب ترتيب الرتب من الأعلى إلى الأدنى.", components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }
      if (id === "lt_home") return i.update(mainControlPanel());
      if (id === "lt_bank") return i.update(bankControlPanel());
      if (id === "lt_cia") return i.update(ciaControlPanel());
      if (id === "lt_military") return i.update(militaryControlPanel());
      if (id === "lt_military_sector_add") {
        if(!isAdmin(i)) return i.reply({content:"إضافة القطاعات للإدارة فقط.",ephemeral:true});
        return i.showModal(makeModal("lt_military_sector_add_modal","إضافة قطاع جديد",[["sector","اسم القطاع"]]));
      }
      if (id === "lt_military_manager_set") {
        if(!isAdmin(i)) return i.reply({content:"تعيين مسؤولي القطاعات للإدارة فقط.",ephemeral:true});
        return i.showModal(makeModal("lt_military_manager_modal","تعيين مسؤول قطاع",[["sector","اسم القطاع"],["member","منشن المسؤول أو ID"]]));
      }
      if (id === "lt_military_sector_list") {
        const names=Object.keys(db.military?.sectors||{});
        const body=names.length?names.map(name=>{const x=db.military.sectors[name];return "**"+name+"** — "+(x.ranks||[]).length+" رتبة — المسؤولون: "+((x.managerIds||[]).map(uid=>"<@"+uid+">").join("، ")||"لم يحدد");}).join("\n"):"لا توجد قطاعات مسجلة.";
        return i.reply({embeds:[makeEmbed("قائمة القطاعات العسكرية",body,0x243B5A)],ephemeral:true});
      }
      if (id === "lt_identity") return i.update(identityControlPanel());
      if (id === "lt_trips") return i.update(tripsControlPanel());
      if (id === "lt_laws") return i.update({ ...lawsPanel() });
      if (id === "lt_identity_create") return i.showModal(makeModal("lt_identity_create_modal","إنشاء هوية جديدة",[["name","اسم الشخصية"],["age","العمر"],["city","مدينة الميلاد"],["gender","الجنس: ذكر أو أنثى"]]));
      if (id === "lt_identity_list") {
        const rows=await supabaseRequest("identities?guild_id=eq."+i.guild.id+"&user_id=eq."+i.user.id+"&select=id,name,age,city,gender,status&order=created_at.asc");
        return i.reply({embeds:[makeEmbed("هوياتي",rows.length?rows.map(x=>"**"+x.id+"** — "+x.name+"، "+x.age+" — "+x.city+" — "+x.gender+" — "+x.status).join("\n"):"لا توجد هويات مسجلة.")],ephemeral:true});
      }
      if (id === "lt_identity_delete") return i.showModal(makeModal("lt_identity_delete_modal","حذف هوية",[["id","رقم الهوية"]]));
      if (id === "lt_identity_fingerprint") return i.showModal(makeModal("lt_identity_fingerprint_modal","جهاز التبصيم",[["id","رقم الهوية"]]));
      if (id === "lt_trip_current") {
        const trip=db.rpSystems?.trips?.[i.guild.id];
        if(!trip?.active) return i.reply({content:"لا توجد رحلة نشطة حاليًا.",ephemeral:true});
        return i.reply({embeds:[makeEmbed("الرحلة الحالية","**صاحب الرحلة:** "+trip.owner+"\n**المساعد:** "+trip.assistant+"\n**الوقت:** "+trip.time+"\n**الأخبار:** "+trip.news,0xC9A227)],ephemeral:true});
      }
      if (id === "lt_trip_start" || id === "lt_trip_hurricane") {
        if(!isAdmin(i)) return i.reply({content:"إدارة الرحلات للإدارة فقط.",ephemeral:true});
        const hurricane=id==="lt_trip_hurricane";
        return i.showModal(makeModal(hurricane?"lt_trip_hurricane_modal":"lt_trip_start_modal",hurricane?"تجديد الرحلة (هوريكان)":"بدء رحلة جديدة",[["owner","صاحب الرحلة"],["assistant","مساعد الرحلة"],["time","وقت الرحلة"],["news","أخبار الرحلة",TextInputStyle.Paragraph,800]]));
      }
      if (id === "lt_trip_end") {
        if(!isAdmin(i)) return i.reply({content:"إنهاء الرحلات للإدارة فقط.",ephemeral:true});
        const trip=db.rpSystems?.trips?.[i.guild.id];
        if(!trip?.active) return i.reply({content:"لا توجد رحلة نشطة.",ephemeral:true});
        trip.active=false;trip.endedAt=new Date().toISOString();trip.endedBy=i.user.id;saveDatabase();
        return i.reply({content:"تم إنهاء الرحلة الحالية.",ephemeral:true});
      }
      if (id === "lt_cia_people") return i.update(ciaSectionPanel("people"));
      if (id === "lt_cia_ranks") return i.update(ciaSectionPanel("ranks"));
      if (id === "lt_cia_jobs") return i.update(ciaSectionPanel("jobs"));
      if (id === "lt_cia_budget") return i.update(ciaSectionPanel("budget"));
      if (id === "lt_cia_vehicles") return i.update(ciaSectionPanel("vehicles"));
      if (id === "lt_cia_laws") return i.update(ciaSectionPanel("laws"));
      if (id === "lt_cia_budget_view") {
        const system = ensureSalarySystem(i.guild.id);
        const ledger = system.ledger.filter(x => x.sector === "cia");
        return i.reply({embeds:[makeEmbed("ميزانية قطاع C.I.A","**الرصيد المتاح:** "+Number(system.budgets.cia||0).toLocaleString("en-US")+" ريال\n**عدد العمليات:** "+ledger.length,0xC9A227)],ephemeral:true});
      }
      if (id === "lt_cia_budget_add" || id === "lt_cia_budget_spend") {
        if(!canManageCIA(i)) return i.reply({content:"إدارة ميزانية CIA لمسؤولي القطاع فقط.",ephemeral:true});
        const spend=id==="lt_cia_budget_spend";
        return i.showModal(makeModal(spend?"lt_cia_budget_spend_modal":"lt_cia_budget_add_modal",spend?"تسجيل مصروف CIA":"إضافة مبلغ لميزانية CIA",[["amount","المبلغ"],["reason","السبب",TextInputStyle.Paragraph,500]]));
      }
      if (id === "lt_cia_vehicle_list") {
        const rows=(db.ciaVehicles?.[i.guild.id]||[]);
        const body=rows.length?rows.slice(-25).map((v,n)=>(n+1)+". **"+v.name+"** — اللوحة: "+v.plate+" — العهدة: "+(v.assignedTo?"<@"+v.assignedTo+">":"غير محددة")).join("\n"):"لا توجد مركبات مسجلة للقطاع.";
        return i.reply({embeds:[makeEmbed("سجل مركبات C.I.A",body,0x111111)],ephemeral:true});
      }
      if (id === "lt_cia_vehicle_add") {
        if(!canManageCIA(i)) return i.reply({content:"إضافة مركبات CIA لمسؤولي القطاع فقط.",ephemeral:true});
        return i.showModal(makeModal("lt_cia_vehicle_add_modal","تسجيل مركبة CIA",[["name","اسم أو نوع المركبة"],["plate","رقم اللوحة"],["member","منشن المستلم أو ID (اختياري)"]]));
      }
      if (id === "lt_cia_vehicle_remove") {
        if(!canManageCIA(i)) return i.reply({content:"إدارة مركبات CIA لمسؤولي القطاع فقط.",ephemeral:true});
        return i.showModal(makeModal("lt_cia_vehicle_remove_modal","حذف مركبة CIA",[["plate","رقم لوحة المركبة"]]));
      }
      if (id === "lt_cia_law_list") {
        const laws=db.ciaLaws||[];
        return i.reply({embeds:[makeEmbed("قوانين قطاع C.I.A",laws.length?laws.map((x,n)=>(n+1)+". "+x).join("\n\n"):"لا توجد قوانين مسجلة.",0x111111)],ephemeral:true});
      }
      if (id === "lt_cia_law_add" || id === "lt_cia_law_remove") {
        if(!canManageCIA(i)) return i.reply({content:"إدارة قوانين CIA لمسؤولي القطاع فقط.",ephemeral:true});
        const add=id==="lt_cia_law_add";
        return i.showModal(makeModal(add?"lt_cia_law_add_modal":"lt_cia_law_remove_modal",add?"إضافة قانون CIA":"حذف قانون CIA",add?[["law","نص القانون",TextInputStyle.Paragraph,1500]]:[["number","رقم القانون"]]));
      }
      if (id === "lt_cia_staff_list") {
        const records=Object.values(db.military?.members||{}).filter(r=>r.guildId===i.guild.id&&r.sector==="CIA"&&r.status!=="مفصول");
        const body=records.length?records.slice(0,25).map((r,n)=>(n+1)+". <@"+r.userId+"> — **"+(r.name||"بدون اسم")+"** — "+r.rank+" — "+(r.status||"على رأس العمل")).join("\\n"):"لا يوجد موظفون مسجلون في قطاع CIA.";
        return i.reply({embeds:[makeEmbed("كشف موظفي C.I.A",body,0x111111)],ephemeral:true});
      }
      if (id === "lt_cia_staff_profile") {
        const r=db.military?.members?.[i.user.id];
        if(!r||r.guildId!==i.guild.id||r.sector!=="CIA"||r.status==="مفصول") return i.reply({content:"لا يوجد لك ملف عسكري نشط في قطاع CIA.",ephemeral:true});
        return i.reply({embeds:[makeEmbed("ملفي العسكري | C.I.A","**الاسم:** "+(r.name||i.user.username)+"\\n**الرتبة:** "+r.rank+"\\n**الهوية:** "+(r.identityNumber||"غير مسجلة")+"\\n**الوحدة:** "+(r.unit||"غير محددة")+"\\n**الونقات:** "+(r.wings||0)+"\\n**الحالة:** "+(r.duty?.activeSince?"مباشر الآن":r.status||"على رأس العمل"))],ephemeral:true});
      }
      if (id === "lt_cia_rank_list") {
        const ranks=db.military?.sectors?.CIA?.ranks||[];
        return i.reply({embeds:[makeEmbed("رتب قطاع C.I.A",ranks.length?ranks.map((r,n)=>(n+1)+". **"+r+"**").join("\\n"):"لا توجد رتب مسجلة لقطاع CIA.")],ephemeral:true});
      }
      if (id === "lt_cia_job_list") {
        const jobs=db.sectors?.CIA?.jobs||{};
        const body=Object.entries(jobs).map(([name,j])=>"**"+name+"** — "+((j.ranks||[]).length)+" رتبة").join("\\n");
        return i.reply({embeds:[makeEmbed("وظائف قطاع C.I.A",body||"لا توجد وظائف مسجلة حاليًا.")],ephemeral:true});
      }
      if (id === "lt_cia_job_add") {
        if(!canManageCIA(i)) return i.reply({content:"إضافة وظائف CIA لمسؤولي القطاع فقط.",ephemeral:true});
        return i.showModal(makeModal("lt_cia_job_add_modal","إضافة وظيفة CIA",[["job","اسم الوظيفة"]]));
      }
      if (id === "lt_cia_job_manager") {
        if(!canManageCIA(i)) return i.reply({content:"تعيين مسؤولي الوظائف لمسؤولي CIA فقط.",ephemeral:true});
        return i.showModal(makeModal("lt_cia_job_manager_modal","تعيين مسؤول وظيفة CIA",[["job","اسم الوظيفة المسجلة"],["member","منشن المسؤول أو ID"]]));
      }
      if (id === "lt_cia_rank_add") {
        if(!canManageCIA(i)) return i.reply({content:"إضافة الرتب لمسؤول CIA أو إدارة السيرفر فقط.",ephemeral:true});
        return i.showModal(makeModal("lt_cia_rank_add_modal","إضافة رتبة CIA",[["rank","اسم الرتبة"]]));
      }
      if (id === "lt_cia_staff_hire") return i.showModal(makeModal("lt_cia_hire_modal","تعيين موظف CIA",[["member","منشن العضو أو ID"],["rank","اسم الرتبة المسجلة"],["identity","رقم الهوية"],["unit","القسم أو الوحدة"]]));
      if (id === "lt_cia_staff_promote") return i.showModal(makeModal("lt_cia_promote_modal","ترقية موظف CIA",[["member","منشن العضو أو ID"],["rank","الرتبة الجديدة"]]));
      if (id === "lt_cia_staff_remove") return i.showModal(makeModal("lt_cia_remove_modal","فصل موظف CIA",[["member","منشن العضو أو ID"]]));
      if (id === "lt_cia_duty_in" || id === "lt_cia_duty_out") {
        const rec=db.military?.members?.[i.user.id];
        if(!rec||rec.guildId!==i.guild.id||rec.sector!=="CIA"||rec.status==="مفصول") return i.reply({content:"لا يوجد لك ملف CIA نشط.",ephemeral:true});
        rec.duty ||= {totalMs:0,sessions:[],activeSince:null}; rec.duty.sessions ||= [];
        if(id==="lt_cia_duty_in"){
          if(rec.duty.activeSince) return i.reply({content:"أنت مسجل مباشرة بالفعل.",ephemeral:true});
          rec.duty.activeSince=new Date().toISOString(); rec.duty.lastCheckIn=rec.duty.activeSince; rec.status="مباشر"; saveDatabase();
          return i.reply({embeds:[makeEmbed("تم تسجيل المباشرة","بدأت مباشرتك في قطاع CIA بتاريخ "+new Date(rec.duty.activeSince).toLocaleString("ar-SA"),0x2E8B57)],ephemeral:true});
        }
        if(!rec.duty.activeSince) return i.reply({content:"لا يوجد تسجيل مباشرة مفتوح.",ephemeral:true});
        const begin=new Date(rec.duty.activeSince),finish=new Date(),ms=finish-begin;
        rec.duty.sessions.push({checkIn:begin.toISOString(),checkOut:finish.toISOString(),durationMs:ms}); rec.duty.totalMs=(rec.duty.totalMs||0)+ms; rec.duty.lastCheckOut=finish.toISOString(); rec.duty.activeSince=null; rec.status="على رأس العمل"; saveDatabase();
        return i.reply({embeds:[makeEmbed("تم تسجيل الخروج","مدة المباشرة: "+Math.floor(ms/3600000)+" ساعة و"+Math.floor(ms%3600000/60000)+" دقيقة",0xC9A227)],ephemeral:true});
      }

      if (id === "lt_bank_balance") {
        const account = await ensureBankAccount(i.guild.id, i.user.id);
        return i.reply({ embeds:[makeEmbed("حساب NIGHT CITY RP BANK", "**صاحب الحساب:** "+i.user+"\\n**رقم الحساب:** "+account.account_id+"\\n**الرصيد:** "+Number(account.balance).toLocaleString("en-US"))], ephemeral:true });
      }
      if (id === "lt_bank_statement") {
        const rows = await supabaseRequest("bank_balances?guild_id=eq."+i.guild.id+"&user_id=eq."+i.user.id+"&select=account_id,balance,created_at,updated_at");
        const account = rows[0] || await ensureBankAccount(i.guild.id,i.user.id);
        return i.reply({ embeds:[makeEmbed("كشف حسابك", "**رقم الحساب:** "+account.account_id+"\\n**الرصيد الحالي:** "+Number(account.balance).toLocaleString("en-US")+"\\n**آخر تحديث:** "+(account.updated_at ? new Date(account.updated_at).toLocaleString("ar-SA") : "لا يوجد"))], ephemeral:true });
      }
      if (id === "lt_bank_transfer") return i.showModal(makeModal("lt_bank_transfer_modal", "تحويل أموال", [["account","رقم الحساب أو منشن العضو"],["amount","المبلغ"]]));
      if (id === "lt_bank_add" || id === "lt_bank_deduct") {
        const manager=db.config.bankManagerRoleId&&i.member?.roles?.cache?.has(db.config.bankManagerRoleId);
        if(!isAdmin(i)&&!manager) return i.reply({content:"إضافة وخصم الأموال للإدارة أو رتبة إدارة البنك المحددة فقط.",ephemeral:true});
        const add=id==="lt_bank_add";
        return i.showModal(makeModal(add?"lt_bank_add_modal":"lt_bank_deduct_modal",add?"إضافة رصيد إلى حساب":"خصم رصيد من حساب",[["member","منشن العضو أو Discord ID"],["amount","المبلغ"],["reason","السبب"]]));
      }
      if (id.startsWith("laws_") && !isAdmin(i)) return i.reply({ content: "هذه اللوحة مخصصة للإدارة.", ephemeral: true });
      if (id === "laws_add") return i.showModal(makeModal("law_add_modal", "إضافة قانون", [
        ["section", "رقم القسم من 1 إلى 9"], ["law", "نص القانون", TextInputStyle.Paragraph, 1500]
      ]));
      if (id === "laws_delete") return i.showModal(makeModal("law_delete_modal", "حذف قانون", [
        ["section", "رقم القسم من 1 إلى 9"], ["number", "رقم القانون داخل القسم"]
      ]));
      if (id === "laws_list") return i.reply({ embeds: [makeEmbed("أقسام القوانين", db.laws.map((x, n) => "**" + (n + 1) + ". " + x.name + "** — " + x.laws.length + " قانون").join("\n"))], ephemeral: true });
      if (id === "laws_design") return i.showModal(makeModal("laws_design_modal", "تخصيص لوحة القوانين", [
        ["title", "عنوان اللوحة", TextInputStyle.Short, 100],
        ["description", "وصف اللوحة", TextInputStyle.Paragraph, 1000],
        ["color", "اللون HEX مثل #C9A227", TextInputStyle.Short, 20],
        ["image", "رابط الصورة الرئيسية أو اكتب بدون", TextInputStyle.Short, 500],
        ["thumbnail", "رابط الصورة المصغرة أو اكتب بدون", TextInputStyle.Short, 500]
      ]));
      if (id === "laws_preview") return i.reply({ ...lawsPublicPayload(), ephemeral: true });
      if (id === "laws_home") return i.update(lawsPublicPayload());
      if (id === "laws_publish") { await i.deferReply({ ephemeral: true }); await publishLaws(i.guild); return i.editReply("تم نشر لوحة القوانين بالقائمة المنسدلة في قناة القوانين."); }
      if (id === "activation_open") return i.showModal(makeModal("activation_modal", "طلب التفعيل", [["character", "اسم الشخصية"], ["age", "العمر"]]));
      if (id === "complaint_open") return i.showModal(makeModal("complaint_modal", "تقديم شكوى", [["subject", "موضوع الشكوى"], ["details", "تفاصيل الشكوى", TextInputStyle.Paragraph, 1500]]));
      if (id === "ticket_open") return i.showModal(makeModal("ticket_modal", "استبيان التذكرة", [["subject", "نوع المشكلة"], ["details", "اشرح المشكلة", TextInputStyle.Paragraph, 1500]]));
      if (id.startsWith("jobapp_accept_") || id.startsWith("jobapp_reject_")) {
        const accepted = id.startsWith("jobapp_accept_");
        const applicationId = id.slice(accepted ? "jobapp_accept_".length : "jobapp_reject_".length);
        const application = db.applications?.[applicationId];
        if (!application || application.guildId !== i.guild.id) return i.reply({ content: "طلب التوظيف غير موجود.", ephemeral: true });
        if (application.status !== "pending") return i.reply({ content: "تمت معالجة هذا الطلب مسبقًا.", ephemeral: true });
        const sector = db.sectors?.[application.sector];
        const job = sector?.jobs?.[application.job];
        const allowed = isAdmin(i) || (sector?.managerIds || []).includes(i.user.id) || (job?.managerIds || []).includes(i.user.id);
        if (!allowed) return i.reply({ content: "هذه المراجعة لمسؤولي القطاع أو الوظيفة فقط.", ephemeral: true });
        const applicant = await i.guild.members.fetch(application.userId).catch(() => null);
        if (accepted && job?.roleId) {
          const role = await i.guild.roles.fetch(job.roleId).catch(() => null);
          if (!applicant || !role) return i.reply({ content: "تعذر منح رتبة الوظيفة؛ تأكد من وجود العضو والرتبة المرتبطة.", ephemeral: true });
          if (role.position >= i.guild.members.me.roles.highest.position) return i.reply({ content: "رتبة البوت يجب أن تكون أعلى من رتبة الوظيفة.", ephemeral: true });
          await applicant.roles.add(role, "NIGHT CITY RP job application approved");
        }
        application.status = accepted ? "approved" : "rejected";
        application.reviewedBy = i.user.id; application.reviewedAt = new Date().toISOString();
        saveDatabase();
        await i.update({
          embeds: [makeEmbed(accepted ? "تم قبول طلب التوظيف" : "تم رفض طلب التوظيف",
            "**رقم الطلب:** " + application.id + "\n**المتقدم:** <@" + application.userId + ">\n**القطاع:** " + application.sector + "\n**الوظيفة:** " + application.job + "\n**المراجع:** " + i.user)],
          components: []
        });
        if (applicant) await applicant.send(accepted
          ? "تم قبول طلبك في NIGHT CITY RP لقطاع " + application.sector + " — " + application.job + "."
          : "نعتذر، تم رفض طلبك في NIGHT CITY RP لقطاع " + application.sector + " — " + application.job + ".").catch(() => {});
        const logChannel = db.config?.logsChannelId ? await i.guild.channels.fetch(db.config.logsChannelId).catch(() => null) : null;
        if (logChannel) await logChannel.send({ embeds: [makeEmbed("قرار طلب توظيف", "**الطلب:** " + application.id + "\n**المتقدم:** <@" + application.userId + ">\n**القطاع:** " + application.sector + "\n**الوظيفة:** " + application.job + "\n**القرار:** " + (accepted ? "قبول" : "رفض") + "\n**المراجع:** " + i.user)] }).catch(() => {});
        return;
      }
      if (id.startsWith("case_claim_")) {
        const parts = id.split("_"), type = parts[2], channelId = parts.slice(3).join("_");
        const store = type === "ticket" ? db.tickets : db.complaints, record = store[channelId];
        if (!record || record.status !== "open") return i.reply({ content: "الحالة غير متاحة.", ephemeral: true });
        const staff = i.member?.roles?.cache?.has(db.config.staffRoleId);
        if (!isAdmin(i) && !staff) return i.reply({ content: "استلام التذاكر لفريق الدعم والإدارة فقط.", ephemeral: true });
        if (record.claimedBy && record.claimedBy !== i.user.id) return i.reply({ content: "التذكرة مستلمة بالفعل من <@" + record.claimedBy + ">.", ephemeral: true });
        record.claimedBy = i.user.id; record.claimedAt = new Date().toISOString(); saveDatabase();
        await i.channel.send({ content: "🙋 تم استلام التذكرة بواسطة " + i.user + "." });
        return i.reply({ content: "أصبحت التذكرة بعهدتك.", ephemeral: true });
      }
      if (id.startsWith("case_transfer_")) {
        const parts = id.split("_"), type = parts[2], channelId = parts.slice(3).join("_");
        const store = type === "ticket" ? db.tickets : db.complaints, record = store[channelId];
        if (!record || record.status !== "open") return i.reply({ content: "الحالة غير متاحة.", ephemeral: true });
        const staff = i.member?.roles?.cache?.has(db.config.staffRoleId);
        if (!isAdmin(i) && !staff) return i.reply({ content: "تحويل التذاكر لفريق الدعم والإدارة فقط.", ephemeral: true });
        const modal = makeModal("case_transfer_modal_" + type + "_" + channelId, "تحويل التذكرة", [
          ["target", "منشن العضو أو اكتب ID"]
        ]);
        return i.showModal(modal);
      }
      if (id.startsWith("case_close_")) {
        const parts = id.split("_"), type = parts[2], channelId = parts.slice(3).join("_");
        const store = type === "ticket" ? db.tickets : db.complaints, record = store[channelId];
        if (!record || record.status !== "open") return i.reply({ content: "هذه الحالة مغلقة بالفعل.", ephemeral: true });
        const staff = i.member?.roles?.cache?.has(db.config.staffRoleId);
        if (i.user.id !== record.userId && !isAdmin(i) && !staff) return i.reply({ content: "لا تملك صلاحية إغلاق هذه الحالة.", ephemeral: true });
        record.status = "closed"; record.closedAt = new Date().toISOString(); saveDatabase();
        await i.reply({ content: "سيتم إغلاق الحالة بعد ثوانٍ.", ephemeral: true });
        setTimeout(() => i.channel?.delete().catch(() => {}), 3000);
        return;
      }
      if (id.startsWith("identity_accept_") || id.startsWith("identity_reject_")) {
        if (!isAdmin(i)) return i.reply({ content: "اعتماد الهويات للإدارة فقط.", ephemeral: true });
        const accepted = id.startsWith("identity_accept_"), identityId = id.slice(accepted ? "identity_accept_".length : "identity_reject_".length);
        const rows = await supabaseRequest("identities?id=eq." + encodeURIComponent(identityId) + "&guild_id=eq." + i.guild.id + "&select=id,user_id,name,status");
        if (!rows.length) return i.reply({ content: "الهوية غير موجودة.", ephemeral: true });
        const identity = rows[0];
        if (identity.status !== "pending") return i.reply({ content: "تمت معالجة هذه الهوية مسبقًا.", ephemeral: true });
        await supabaseRequest("identities?id=eq." + encodeURIComponent(identityId) + "&guild_id=eq." + i.guild.id, "PATCH", { status: accepted ? "approved" : "rejected" }, "return=minimal");
        await i.update({ embeds: [makeEmbed(accepted ? "تم اعتماد الهوية" : "تم رفض الهوية", "**الهوية:** " + identity.id + "\n**الاسم:** " + identity.name + "\n**العضو:** <@" + identity.user_id + ">\n**بواسطة:** " + i.user)], components: [] });
        const member = await i.guild.members.fetch(identity.user_id).catch(() => null);
        if (member) await member.send(accepted ? "تم اعتماد هويتك في NIGHT CITY RP: " + identity.id : "تم رفض طلب هويتك في NIGHT CITY RP: " + identity.id).catch(() => {});
        return;
      }
      if (id.startsWith("activation_accept_") || id.startsWith("activation_reject_")) {
        if (!isAdmin(i)) return i.reply({ content: "هذه العملية للإدارة فقط.", ephemeral: true });
        const accepted = id.startsWith("activation_accept_"), userId = id.split("_").pop();
        const member = await i.guild.members.fetch(userId).catch(() => null);
        if (!member) return i.reply({ content: "تعذر العثور على العضو.", ephemeral: true });
        if (accepted && db.config.memberRoleId) await member.roles.add(db.config.memberRoleId);
        await i.update({ embeds: [makeEmbed(accepted ? "تم قبول التفعيل" : "تم رفض التفعيل", "العضو: <@" + userId + ">\nبواسطة: <@" + i.user.id + ">")], components: [] });
        await member.send(accepted ? "تم قبول طلب تفعيلك في NIGHT CITY RP." : "نعتذر، تم رفض طلب تفعيلك في NIGHT CITY RP.").catch(() => {});
        return;
      }
    }

    if (i.isModalSubmit()) {

      if (i.customId === "laws_design_modal") {
        if (!isAdmin(i)) return i.reply({ content: "تخصيص لوحة القوانين للإدارة فقط.", ephemeral: true });
        const title = i.fields.getTextInputValue("title").trim();
        const description = i.fields.getTextInputValue("description").trim();
        const colorInput = i.fields.getTextInputValue("color").trim();
        const imageInput = i.fields.getTextInputValue("image").trim();
        const thumbnailInput = i.fields.getTextInputValue("thumbnail").trim();
        const hex = colorInput.replace(/^#/, "");
        if (!title || !description) return i.reply({ content: "العنوان والوصف مطلوبان.", ephemeral: true });
        if (!/^[0-9A-Fa-f]{6}$/.test(hex)) return i.reply({ content: "صيغة اللون غير صحيحة. استخدم مثل #C9A227.", ephemeral: true });
        const validImage = value => !value || value === "بدون" || /^https?:\/\//i.test(value);
        if (!validImage(imageInput) || !validImage(thumbnailInput)) return i.reply({ content: "روابط الصور يجب أن تبدأ بـ https:// أو http:// أو اكتب بدون.", ephemeral: true });
        db.config.lawsPanel = {
          title, description, color: parseInt(hex, 16),
          image: imageInput === "بدون" ? "" : imageInput,
          thumbnail: thumbnailInput === "بدون" ? "" : thumbnailInput
        };
        saveDatabase();
        return i.reply({ content: "تم حفظ تصميم لوحة القوانين. استخدم معاينة اللوحة ثم انشرها عند الانتهاء.", ephemeral: true });
      }

      if (i.customId === "lt_military_sector_add_modal") {
        if(!isAdmin(i)) return i.reply({content:"إضافة القطاعات للإدارة فقط.",ephemeral:true});
        const name=i.fields.getTextInputValue("sector").trim();
        if(!name||name.length>60) return i.reply({content:"اسم القطاع مطلوب وبحد أقصى 60 حرفًا.",ephemeral:true});
        db.military||={sectors:{},members:{}};db.military.sectors||={};db.sectors||={};
        if(db.military.sectors[name]||db.sectors[name]) return i.reply({content:"هذا القطاع مسجل مسبقًا.",ephemeral:true});
        db.military.sectors[name]={ranks:[],managerIds:[],createdBy:i.user.id,createdAt:new Date().toISOString()};
        db.sectors[name]={jobs:{},managerIds:[]};saveDatabase();
        return i.reply({content:"تم إنشاء قطاع **"+name+"**. يمكنك الآن إضافة الوظائف والرتب وتعيين المسؤولين.",ephemeral:true});
      }
      if (i.customId === "lt_military_manager_modal") {
        if(!isAdmin(i)) return i.reply({content:"تعيين مسؤولي القطاعات للإدارة فقط.",ephemeral:true});
        const name=i.fields.getTextInputValue("sector").trim(),raw=i.fields.getTextInputValue("member").trim(),uid=raw.match(/\d{15,22}/)?.[0];
        if(!uid) return i.reply({content:"أدخل منشن عضو صحيحًا أو Discord ID.",ephemeral:true});
        const member=await i.guild.members.fetch(uid).catch(()=>null);
        if(!member) return i.reply({content:"لم يتم العثور على العضو.",ephemeral:true});
        const militarySector=db.military?.sectors?.[name],businessSector=db.sectors?.[name];
        if(!militarySector&&!businessSector) return i.reply({content:"القطاع غير موجود.",ephemeral:true});
        if(militarySector){militarySector.managerIds||=[];if(!militarySector.managerIds.includes(uid))militarySector.managerIds.push(uid);}
        if(businessSector){businessSector.managerIds||=[];if(!businessSector.managerIds.includes(uid))businessSector.managerIds.push(uid);}
        if(name==="CIA"&&militarySector) militarySector.managerIds=Array.from(new Set(militarySector.managerIds));
        await grantApplicationReviewAccess(i.guild,uid);saveDatabase();
        return i.reply({content:"تم تعيين "+member+" مسؤولًا عن قطاع **"+name+"**.",ephemeral:true});
      }
      if (i.customId === "lt_identity_create_modal") {
        await i.deferReply({ephemeral:true});
        const existing=await supabaseRequest("identities?guild_id=eq."+i.guild.id+"&user_id=eq."+i.user.id+"&select=id");
        if(existing.length>=4) return i.editReply("وصلت إلى الحد الأعلى: أربع هويات.");
        const name=i.fields.getTextInputValue("name").trim(),age=Number(i.fields.getTextInputValue("age").trim()),city=i.fields.getTextInputValue("city").trim(),gender=i.fields.getTextInputValue("gender").trim();
        if(!name||!Number.isInteger(age)||age<1||age>120||!city||!["ذكر","أنثى"].includes(gender)) return i.editReply("تحقق من البيانات: العمر رقم صحيح، والجنس ذكر أو أنثى.");
        const identity={id:"LT-"+Date.now().toString(36).toUpperCase()+"-"+Math.random().toString(36).slice(2,6).toUpperCase(),guild_id:i.guild.id,user_id:i.user.id,name,age,city,gender,status:"pending"};
        await supabaseRequest("identities","POST",identity,"return=minimal");
        const review=db.config.reviewChannelId?await i.guild.channels.fetch(db.config.reviewChannelId).catch(()=>null):null;
        if(review){const row=new ActionRowBuilder().addComponents(button("identity_accept_"+identity.id,"اعتماد الهوية",ButtonStyle.Success),button("identity_reject_"+identity.id,"رفض الهوية",ButtonStyle.Danger));await review.send({embeds:[makeEmbed("طلب هوية جديد","**العضو:** "+i.user+"\n**رقم الهوية:** "+identity.id+"\n**الاسم:** "+name+"\n**العمر:** "+age+"\n**المدينة:** "+city+"\n**الجنس:** "+gender)],components:[row]});}
        await i.user.send("تم استلام طلب هويتك في NIGHT CITY RP. رقم الهوية: **"+identity.id+"**. الحالة: بانتظار الاعتماد.").catch(()=>{});
        return i.editReply("تم إرسال طلب الهوية للإدارة. رقمها: **"+identity.id+"**.");
      }
      if (i.customId === "lt_identity_delete_modal") {
        const id=i.fields.getTextInputValue("id").trim(),rows=await supabaseRequest("identities?id=eq."+encodeURIComponent(id)+"&guild_id=eq."+i.guild.id+"&user_id=eq."+i.user.id+"&select=id");
        if(!rows.length) return i.reply({content:"لم يتم العثور على هوية تخصك بهذا الرقم.",ephemeral:true});
        await supabaseRequest("identities?id=eq."+encodeURIComponent(id)+"&guild_id=eq."+i.guild.id+"&user_id=eq."+i.user.id,"DELETE");
        return i.reply({content:"تم حذف الهوية **"+id+"**.",ephemeral:true});
      }
      if (i.customId === "lt_identity_fingerprint_modal") {
        if(!isAdmin(i)) return i.reply({content:"جهاز التبصيم للإدارة فقط.",ephemeral:true});
        const id=i.fields.getTextInputValue("id").trim(),rows=await supabaseRequest("identities?id=eq."+encodeURIComponent(id)+"&guild_id=eq."+i.guild.id+"&select=id,user_id,name,age,city,gender,status");
        if(!rows.length) return i.reply({content:"لا توجد بصمة مطابقة لرقم الهوية.",ephemeral:true});
        const x=rows[0];
        return i.reply({embeds:[makeEmbed("نتيجة جهاز التبصيم","**رقم الهوية:** "+x.id+"\n**صاحب الهوية:** <@"+x.user_id+">\n**الاسم:** "+x.name+"\n**العمر:** "+x.age+"\n**المدينة:** "+x.city+"\n**الجنس:** "+x.gender+"\n**الحالة:** "+x.status)],ephemeral:true});
      }
      if (i.customId === "lt_trip_start_modal" || i.customId === "lt_trip_hurricane_modal") {
        if(!isAdmin(i)) return i.reply({content:"إدارة الرحلات للإدارة فقط.",ephemeral:true});
        const rp=db.rpSystems||={trips:{}};rp.trips||={};
        const previous=rp.trips[i.guild.id],hurricane=i.customId==="lt_trip_hurricane_modal";
        if(!hurricane&&previous?.active) return i.reply({content:"توجد رحلة نشطة بالفعل. استخدم تجديد الرحلة أو أنهها أولًا.",ephemeral:true});
        if(hurricane&&previous?.active){previous.active=false;previous.endedAt=new Date().toISOString();}
        const trip={active:true,owner:i.fields.getTextInputValue("owner").trim(),assistant:i.fields.getTextInputValue("assistant").trim()||"غير محدد",time:i.fields.getTextInputValue("time").trim(),news:i.fields.getTextInputValue("news").trim()||"لا توجد أخبار",startedBy:i.user.id,startedAt:new Date().toISOString(),renewedAfterHurricane:hurricane};
        rp.trips[i.guild.id]=trip;saveDatabase();
        return i.reply({embeds:[makeEmbed(hurricane?"🌪️ تم تجديد الرحلة":"╭・✈️・رحلات NIGHT CITY RP・╮","**صاحب الرحلة:** "+trip.owner+"\n**المساعد:** "+trip.assistant+"\n**الوقت:** "+trip.time+"\n**أخبار الرحلة:** "+trip.news,0xC9A227)]});
      }
      if (["lt_cia_budget_add_modal","lt_cia_budget_spend_modal"].includes(i.customId)) {
        if(!canManageCIA(i)) return i.reply({content:"هذه العملية لمسؤولي CIA فقط.",ephemeral:true});
        const amount=Number(i.fields.getTextInputValue("amount").trim()),reason=i.fields.getTextInputValue("reason").trim();
        if(!Number.isSafeInteger(amount)||amount<1) return i.reply({content:"أدخل مبلغًا صحيحًا أكبر من صفر.",ephemeral:true});
        const system=ensureSalarySystem(i.guild.id);
        const spend=i.customId==="lt_cia_budget_spend_modal";
        const current=Number(system.budgets.cia||0);
        if(spend&&current<amount) return i.reply({content:"رصيد الميزانية لا يكفي لهذا المصروف.",ephemeral:true});
        system.budgets.cia=current+(spend?-amount:amount);
        system.ledger.push({sector:"cia",type:spend?"صرف":"إضافة",amount,reason,actorId:i.user.id,createdAt:new Date().toISOString()});
        db.ciaFinance||={}; db.ciaFinance[i.guild.id]={balance:system.budgets.cia,ledger:system.ledger.filter(x=>x.sector==="cia")};
        saveDatabase();
        const logs=db.auditLogs||=[]; logs.push({guildId:i.guild.id,actorId:i.user.id,action:spend?"cia_budget_spend":"cia_budget_add",amount,reason,createdAt:new Date().toISOString()});
        saveDatabase();
        return i.reply({embeds:[makeEmbed("تم تحديث ميزانية C.I.A","**العملية:** "+(spend?"مصروف":"إضافة")+"\n**المبلغ:** "+amount.toLocaleString("en-US")+"\n**الرصيد الجديد:** "+system.budgets.cia.toLocaleString("en-US")+"\n**السبب:** "+reason,0xC9A227)],ephemeral:true});
      }
      if (i.customId === "lt_cia_vehicle_add_modal") {
        if(!canManageCIA(i)) return i.reply({content:"هذه العملية لمسؤولي CIA فقط.",ephemeral:true});
        const name=i.fields.getTextInputValue("name").trim(),plate=i.fields.getTextInputValue("plate").trim().toUpperCase(),raw=i.fields.getTextInputValue("member").trim(),uid=raw.match(/\d{15,22}/)?.[0]||null;
        if(!name||!plate) return i.reply({content:"اسم المركبة ورقم اللوحة مطلوبان.",ephemeral:true});
        const vehicles=db.ciaVehicles||={}; const rows=vehicles[i.guild.id]||=[]; if(rows.some(v=>v.plate===plate)) return i.reply({content:"رقم اللوحة مسجل مسبقًا.",ephemeral:true});
        if(uid&&!await i.guild.members.fetch(uid).catch(()=>null)) return i.reply({content:"لم يتم العثور على العضو المستلم.",ephemeral:true});
        rows.push({id:"CIA-"+Date.now().toString(36).toUpperCase(),name,plate,assignedTo:uid,addedBy:i.user.id,createdAt:new Date().toISOString()}); saveDatabase();
        return i.reply({content:"تم تسجيل مركبة **"+name+"** برقم لوحة **"+plate+"** في سجل CIA.",ephemeral:true});
      }
      if (i.customId === "lt_cia_vehicle_remove_modal") {
        if(!canManageCIA(i)) return i.reply({content:"هذه العملية لمسؤولي CIA فقط.",ephemeral:true});
        const plate=i.fields.getTextInputValue("plate").trim().toUpperCase(),vehicles=db.ciaVehicles||={},rows=vehicles[i.guild.id]||[],index=rows.findIndex(v=>v.plate===plate);
        if(index<0) return i.reply({content:"لم يتم العثور على مركبة بهذا الرقم.",ephemeral:true});
        const removed=rows.splice(index,1)[0]; saveDatabase();
        return i.reply({content:"تم حذف المركبة **"+removed.name+"** من سجل CIA.",ephemeral:true});
      }
      if (i.customId === "lt_cia_law_add_modal") {
        if(!canManageCIA(i)) return i.reply({content:"هذه العملية لمسؤولي CIA فقط.",ephemeral:true});
        const law=i.fields.getTextInputValue("law").trim(); if(!law) return i.reply({content:"نص القانون مطلوب.",ephemeral:true});
        db.ciaLaws||=[]; db.ciaLaws.push(law); saveDatabase();
        return i.reply({content:"تمت إضافة القانون إلى لائحة CIA.",ephemeral:true});
      }
      if (i.customId === "lt_cia_law_remove_modal") {
        if(!canManageCIA(i)) return i.reply({content:"هذه العملية لمسؤولي CIA فقط.",ephemeral:true});
        const number=Number(i.fields.getTextInputValue("number").trim());
        if(!Number.isInteger(number)||number<1||number>db.ciaLaws.length) return i.reply({content:"رقم القانون غير صحيح.",ephemeral:true});
        const removed=db.ciaLaws.splice(number-1,1)[0]; saveDatabase();
        return i.reply({content:"تم حذف القانون: "+removed,ephemeral:true});
      }
      if (i.customId === "lt_cia_job_add_modal") {
        if(!canManageCIA(i)) return i.reply({content:"هذه العملية لمسؤولي CIA فقط.",ephemeral:true});
        const name=i.fields.getTextInputValue("job").trim(),sector=db.sectors?.CIA;
        if(!name) return i.reply({content:"اسم الوظيفة مطلوب.",ephemeral:true});
        if(!sector) return i.reply({content:"قطاع CIA غير مهيأ.",ephemeral:true});
        sector.jobs||={};if(sector.jobs[name]) return i.reply({content:"هذه الوظيفة مسجلة مسبقًا.",ephemeral:true});
        sector.jobs[name]={ranks:[...(db.military?.sectors?.CIA?.ranks||[])],managerIds:[],createdBy:i.user.id,createdAt:new Date().toISOString()};
        saveDatabase();
        return i.reply({content:"تمت إضافة وظيفة **"+name+"** إلى قطاع C.I.A.",ephemeral:true});
      }
      if (i.customId === "lt_cia_job_manager_modal") {
        if(!canManageCIA(i)) return i.reply({content:"هذه العملية لمسؤولي CIA فقط.",ephemeral:true});
        const name=i.fields.getTextInputValue("job").trim(),raw=i.fields.getTextInputValue("member").trim(),uid=raw.match(/\d{15,22}/)?.[0],job=db.sectors?.CIA?.jobs?.[name];
        if(!job) return i.reply({content:"الوظيفة غير موجودة في القطاع.",ephemeral:true});
        if(!uid) return i.reply({content:"أدخل منشن عضو صحيحًا أو Discord ID.",ephemeral:true});
        const member=await i.guild.members.fetch(uid).catch(()=>null);if(!member) return i.reply({content:"لم يتم العثور على العضو.",ephemeral:true});
        job.managerIds||=[];if(!job.managerIds.includes(uid))job.managerIds.push(uid);
        await grantApplicationReviewAccess(i.guild,uid);saveDatabase();
        return i.reply({content:"تم تعيين "+member+" مسؤولًا عن وظيفة **"+name+"**.",ephemeral:true});
      }
      if (i.customId === "lt_cia_rank_add_modal") {
        const rank=i.fields.getTextInputValue("rank").trim(),sector=db.military?.sectors?.CIA;
        if(!rank) return i.reply({content:"اسم الرتبة مطلوب.",ephemeral:true});
        if(!sector) return i.reply({content:"قطاع CIA غير مهيأ في النظام العسكري.",ephemeral:true});
        if(!canManageCIA(i)) return i.reply({content:"ليست لديك صلاحية إضافة الرتب.",ephemeral:true});
        sector.ranks ||= []; if(sector.ranks.includes(rank)) return i.reply({content:"الرتبة مسجلة مسبقًا.",ephemeral:true});
        sector.ranks.push(rank);
        for(const ciaJob of Object.values(db.sectors?.CIA?.jobs||{})){ciaJob.ranks||=[];if(!ciaJob.ranks.includes(rank))ciaJob.ranks.push(rank);}
        let discordRole=i.guild.roles.cache.find(r=>r.name===rank);
        if(!discordRole) discordRole=await i.guild.roles.create({name:rank,color:0x111111,reason:"إضافة رتبة قطاع CIA من لوحة البوت"});
        saveDatabase();
        return i.reply({content:"تمت إضافة رتبة **"+rank+"** وإنشاء رتبة Discord المطابقة.",ephemeral:true});
      }
      if(["lt_cia_hire_modal","lt_cia_promote_modal","lt_cia_remove_modal"].includes(i.customId)){
        const raw=i.fields.getTextInputValue("member").trim(),uid=raw.match(/\d{15,22}/)?.[0];
        if(!uid) return i.reply({content:"أدخل منشن عضو صحيحًا أو Discord ID.",ephemeral:true});
        const sector=db.military?.sectors?.CIA;
        if(!sector||!canManageCIA(i)) return i.reply({content:"هذه العملية لمسؤول CIA أو إدارة السيرفر فقط.",ephemeral:true});
        const target=await i.guild.members.fetch(uid).catch(()=>null); if(!target) return i.reply({content:"لم يتم العثور على العضو في هذا السيرفر.",ephemeral:true});
        const records=db.military.members ||= {};
        if(i.customId==="lt_cia_hire_modal"){
          const rank=i.fields.getTextInputValue("rank").trim(),identity=i.fields.getTextInputValue("identity").trim(),unit=i.fields.getTextInputValue("unit").trim();
          if(!(sector.ranks||[]).includes(rank)) return i.reply({content:"الرتبة غير مسجلة في CIA.",ephemeral:true});
          if(records[uid]&&records[uid].status!=="مفصول") return i.reply({content:"للعضو سجل عسكري نشط بالفعل.",ephemeral:true});
          records[uid]={guildId:i.guild.id,userId:uid,name:target.user.username,identityNumber:identity,sector:"CIA",rank,unit,wings:0,status:"على رأس العمل",hiredBy:i.user.id,hiredAt:new Date().toISOString(),duty:{totalMs:0,sessions:[],activeSince:null}};
          const hireRole=i.guild.roles.cache.find(r=>r.name===rank);
          if(hireRole){if(hireRole.position>=i.guild.members.me.roles.highest.position)return i.reply({content:"رتبة البوت يجب أن تكون أعلى من رتبة الموظف.",ephemeral:true});await target.roles.add(hireRole);}
        }else{
          const rec=records[uid]; if(!rec||rec.guildId!==i.guild.id||rec.sector!=="CIA"||rec.status==="مفصول") return i.reply({content:"لا يوجد ملف CIA نشط لهذا العضو.",ephemeral:true});
          if(i.customId==="lt_cia_promote_modal"){
            const rank=i.fields.getTextInputValue("rank").trim(); if(!(sector.ranks||[]).includes(rank)) return i.reply({content:"الرتبة الجديدة غير مسجلة في CIA.",ephemeral:true});
            const oldRole=i.guild.roles.cache.find(r=>r.name===rec.rank),newRole=i.guild.roles.cache.find(r=>r.name===rank);
            if(newRole&&newRole.position>=i.guild.members.me.roles.highest.position) return i.reply({content:"رتبة البوت يجب أن تكون أعلى من رتبة الترقية.",ephemeral:true});
            if(oldRole&&target.roles.cache.has(oldRole.id)) await target.roles.remove(oldRole);
            if(newRole) await target.roles.add(newRole); rec.rank=rank;
          }else{
            const role=i.guild.roles.cache.find(r=>r.name===rec.rank);
            if(role&&target.roles.cache.has(role.id)){if(role.position>=i.guild.members.me.roles.highest.position)return i.reply({content:"رتبة البوت يجب أن تكون أعلى من رتبة العضو.",ephemeral:true});await target.roles.remove(role);}
            rec.status="مفصول"; rec.removedBy=i.user.id; rec.removedAt=new Date().toISOString();
          }
        }
        saveDatabase(); const verb=i.customId==="lt_cia_hire_modal"?"تعيين":i.customId==="lt_cia_promote_modal"?"ترقية":"فصل";
        return i.reply({embeds:[makeEmbed("عملية شؤون أفراد CIA","**العملية:** "+verb+"\\n**العضو:** "+target+"\\n**الرتبة:** "+(records[uid].rank||"—")+"\\n**بواسطة:** "+i.user,0xC9A227)],ephemeral:true});
      }
      if (i.customId === "lt_bank_add_modal" || i.customId === "lt_bank_deduct_modal") {
        const manager=db.config.bankManagerRoleId&&i.member?.roles?.cache?.has(db.config.bankManagerRoleId);
        if(!isAdmin(i)&&!manager) return i.reply({content:"ليست لديك صلاحية إدارة أرصدة البنك.",ephemeral:true});
        const raw=i.fields.getTextInputValue("member").trim(),targetId=raw.match(/\d{15,22}/)?.[0],amount=Number(i.fields.getTextInputValue("amount").trim()),reason=i.fields.getTextInputValue("reason").trim();
        if(!targetId||!Number.isSafeInteger(amount)||amount<1) return i.reply({content:"تحقق من العضو والمبلغ المدخل.",ephemeral:true});
        const target=await i.guild.members.fetch(targetId).catch(()=>null);
        if(!target) return i.reply({content:"لم يتم العثور على العضو في السيرفر.",ephemeral:true});
        const kind=i.customId==="lt_bank_add_modal"?"add":"deduct";
        await supabaseRequest("rpc/adjust_bank_balance","POST",{p_guild_id:i.guild.id,p_actor_id:i.user.id,p_target_id:targetId,p_amount:amount,p_action:kind});
        return i.reply({embeds:[makeEmbed(kind==="add"?"تم إيداع الرصيد":"تم خصم الرصيد","**العضو:** "+target+"\n**المبلغ:** "+amount.toLocaleString("en-US")+"\n**السبب:** "+reason,0xC9A227)],ephemeral:true});
      }
      if (i.customId === "lt_bank_transfer_modal") {
        await i.deferReply({ ephemeral: true });
        const accountInput = i.fields.getTextInputValue("account").trim();
        const amount = Number(i.fields.getTextInputValue("amount").trim());
        if (!Number.isSafeInteger(amount) || amount < 1) return i.editReply("أدخل مبلغًا صحيحًا أكبر من صفر.");
        let recipientRows = [];
        const mentionId = accountInput.match(/\\d{15,22}/)?.[0];
        if (mentionId) recipientRows = await supabaseRequest("bank_balances?guild_id=eq."+i.guild.id+"&user_id=eq."+mentionId+"&select=user_id,account_id");
        if (!recipientRows.length) recipientRows = await supabaseRequest("bank_balances?guild_id=eq."+i.guild.id+"&account_id=eq."+encodeURIComponent(accountInput.toUpperCase())+"&select=user_id,account_id");
        if (!recipientRows.length) return i.editReply("لم يتم العثور على الحساب.");
        const targetId = recipientRows[0].user_id;
        if (targetId === i.user.id) return i.editReply("لا يمكنك التحويل إلى حسابك نفسه.");
        await supabaseRequest("rpc/transfer_bank_balance", "POST", { p_guild_id:i.guild.id, p_actor_id:i.user.id, p_target_id:targetId, p_amount:amount });
        return i.editReply("تم تحويل **"+amount.toLocaleString("en-US")+"** إلى <@"+targetId+"> بنجاح.");
      }
      if (i.customId === "law_add_modal" || i.customId === "law_delete_modal") {
        if (!isAdmin(i)) return i.reply({ content: "ليس لديك صلاحية.", ephemeral: true });
        const sectionNumber = Number(i.fields.getTextInputValue("section")), section = db.laws[sectionNumber - 1];
        if (!section) return i.reply({ content: "رقم القسم غير صحيح.", ephemeral: true });
        if (i.customId === "law_add_modal") {
          const law = i.fields.getTextInputValue("law").trim();
          if (!law) return i.reply({ content: "نص القانون فارغ.", ephemeral: true });
          section.laws.push(law); saveDatabase();
          return i.reply({ content: "تمت إضافة القانون إلى قسم " + section.name + ".", ephemeral: true });
        }
        const number = Number(i.fields.getTextInputValue("number"));
        if (!Number.isInteger(number) || number < 1 || number > section.laws.length) return i.reply({ content: "رقم القانون غير صحيح.", ephemeral: true });
        const removed = section.laws.splice(number - 1, 1)[0]; saveDatabase();
        return i.reply({ content: "تم حذف القانون: " + removed, ephemeral: true });
      }
      if (i.customId.startsWith("case_transfer_modal_")) {
        const parts = i.customId.split("_"), type = parts[3], channelId = parts.slice(4).join("_");
        const store = type === "ticket" ? db.tickets : db.complaints, record = store[channelId];
        if (!record || record.status !== "open") return i.reply({ content: "الحالة غير متاحة.", ephemeral: true });
        const raw = i.fields.getTextInputValue("target").trim();
        const userId = raw.match(/\d{15,22}/)?.[0];
        if (!userId) return i.reply({ content: "اكتب منشن صحيحًا أو Discord ID.", ephemeral: true });
        const member = await i.guild.members.fetch(userId).catch(() => null);
        if (!member) return i.reply({ content: "لم يتم العثور على العضو في السيرفر.", ephemeral: true });
        await i.channel.permissionOverwrites.edit(member.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
        if (record.assignedTo) await i.channel.permissionOverwrites.delete(record.assignedTo).catch(() => {});
        record.assignedTo = member.id; record.transferredBy = i.user.id; record.transferredAt = new Date().toISOString(); saveDatabase();
        await i.channel.send({ content: "🔁 تم تحويل التذكرة إلى " + member + " بواسطة " + i.user + "." });
        return i.reply({ content: "تم تحويل التذكرة.", ephemeral: true });
      }
      if (i.customId === "activation_modal") {
        await i.deferReply({ ephemeral: true });
        const character = i.fields.getTextInputValue("character"), age = i.fields.getTextInputValue("age");
        const review = await i.guild.channels.fetch(db.config.reviewChannelId).catch(() => null);
        if (!review) return i.editReply("قناة طلبات التفعيل غير موجودة. نفّذ /setup.");
        const row = new ActionRowBuilder().addComponents(
          button("activation_accept_" + i.user.id, "قبول", ButtonStyle.Success),
          button("activation_reject_" + i.user.id, "رفض", ButtonStyle.Danger)
        );
        await review.send({ embeds: [makeEmbed("طلب تفعيل جديد", "العضو: <@" + i.user.id + ">\nالشخصية: " + character + "\nالعمر: " + age)], components: [row] });
        return i.editReply("تم إرسال طلب التفعيل للإدارة.");
      }
      if (i.customId === "complaint_modal" || i.customId === "ticket_modal") {
        await i.deferReply({ ephemeral: true });
        const type = i.customId === "ticket_modal" ? "ticket" : "complaint";
        const channel = await createCase(i, type, i.fields.getTextInputValue("subject"), i.fields.getTextInputValue("details"));
        return i.editReply(channel ? "تم فتح طلبك: " + channel : "تعذر فتح القناة.");
      }
    }
  } catch (e) {
    console.error("Interaction error:", e);
    if (i.isRepliable()) {
      const msg = { content: "حدث خطأ أثناء تنفيذ الطلب. تحقق من صلاحيات البوت وحاول مجددًا.", ephemeral: true };
      if (i.deferred) await i.editReply(msg).catch(() => {});
      else if (i.replied) await i.followUp(msg).catch(() => {});
      else await i.reply(msg).catch(() => {});
    }
  }
});

client.on("guildMemberAdd", async member => {
  try {
    const memberRole = member.guild.roles.cache.find(role => role.name === "أعضاء");
    if (memberRole) await member.roles.add(memberRole).catch(error => console.error("Member role assignment failed:", error));
    const channelId = db.config?.welcomeChannelId;
    const channel = channelId ? await member.guild.channels.fetch(channelId).catch(() => null) : null;
    if (!channel) return;
    await channel.send({ embeds: [makeEmbed("👑 WELCOME TO NIGHT CITY RP", "ياهلا فيك " + member + "!\nنورت مدينتك، اقرأ القوانين وابدأ رحلتك في NIGHT CITY RP.", 0xC9A227)] });
  } catch (error) { console.error("Welcome message failed:", error); }
});

client.login(TOKEN);
