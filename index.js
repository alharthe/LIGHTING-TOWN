const {
  Client, GatewayIntentBits, ChannelType, SlashCommandBuilder, REST, Routes,
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits
} = require("discord.js");
const fs = require("node:fs");

const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID || null;
if (!TOKEN) throw new Error("Missing DISCORD_TOKEN.");

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers] });
const DB_FILE = "./database.json";
const DEFAULT_LAWS = [
  { name: "التعريفات العامة", description: "التعريفات والمصطلحات المعتمدة في LIGHTING TOWN.", laws: [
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
  data.members ||= {};
  data.applications ||= {};
  data.tickets ||= {};
  data.complaints ||= {};
  if (!Array.isArray(data.laws) || data.laws.reduce((n, s) => n + (s.laws?.length || 0), 0) === 0) data.laws = DEFAULT_LAWS.map(x => ({ ...x, laws: [...x.laws] }));
  data.sectors ||= {};
  data.nextMemberId ||= 1;
  return data;
}
let db = loadDatabase();
function saveDatabase() {
  fs.writeFileSync(DB_FILE + ".tmp", JSON.stringify(db, null, 2));
  fs.renameSync(DB_FILE + ".tmp", DB_FILE);
}
function isAdmin(i) { return Boolean(i.memberPermissions?.has(PermissionFlagsBits.Administrator)); }
function makeEmbed(title, description, color = 0xC9A227) {
  return new EmbedBuilder().setColor(color).setTitle(title).setDescription(description)
    .setFooter({ text: "LIGHTING TOWN" }).setTimestamp();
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
  if (!r) r = await guild.roles.create({ name, color, reason: "LIGHTING TOWN setup" });
  return r;
}
async function getCategory(guild, name, overwrites) {
  let c = guild.channels.cache.find(x => x.type === ChannelType.GuildCategory && x.name === name);
  if (!c) c = await guild.channels.create({ name, type: ChannelType.GuildCategory, permissionOverwrites: overwrites });
  return c;
}
async function getTextChannel(guild, name, parent, overwrites) {
  let c = guild.channels.cache.find(x => x.type === ChannelType.GuildText && x.name === name && x.parentId === parent.id);
  if (!c) c = await guild.channels.create({ name, type: ChannelType.GuildText, parent: parent.id, permissionOverwrites: overwrites });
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
    { id: botId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ReadMessageHistory] }
  ];
  const priv = [
    { id: everyone, deny: [PermissionFlagsBits.ViewChannel] },
    { id: botId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory] },
    { id: staff.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
    { id: admin.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }
  ];
  const pc = await getCategory(guild, "خدمات الأعضاء", pub);
  const ac = await getCategory(guild, "إدارة LIGHTING TOWN", priv);
  const cc = await getCategory(guild, "الشكاوى الخاصة", priv);
  const tc = await getCategory(guild, "تذاكر الدعم الفني", priv);
  const activation = await getTextChannel(guild, "التفعيل", pc, pub);
  const complaints = await getTextChannel(guild, "الشكاوى", pc, pub);
  const support = await getTextChannel(guild, "الدعم-الفني", pc, pub);
  const review = await getTextChannel(guild, "طلبات-التفعيل", ac, priv);
  const logs = await getTextChannel(guild, "سجل-الإدارة", ac, priv);
  const laws = await getTextChannel(guild, "القوانين", pc, pub);
  db.config = { memberRoleId: member.id, staffRoleId: staff.id, adminRoleId: admin.id,
    complaintCategoryId: cc.id, ticketCategoryId: tc.id, activationChannelId: activation.id,
    complaintsChannelId: complaints.id, supportChannelId: support.id, reviewChannelId: review.id,
    logsChannelId: logs.id, lawsChannelId: laws.id };
  saveDatabase();
  return "تم إعداد أقسام وقنوات LIGHTING TOWN.";
}
async function sendPanels(guild) {
  const a = await guild.channels.fetch(db.config.activationChannelId).catch(() => null);
  const c = await guild.channels.fetch(db.config.complaintsChannelId).catch(() => null);
  const t = await guild.channels.fetch(db.config.supportChannelId).catch(() => null);
  if (!a || !c || !t) throw new Error("نفّذ /setup أولاً.");
  await a.send({ embeds: [makeEmbed("LIGHTING TOWN | التفعيل", "اضغط الزر لتقديم طلب التفعيل.")], components: [new ActionRowBuilder().addComponents(button("activation_open", "طلب تفعيل", ButtonStyle.Success, "✅"))] });
  await c.send({ embeds: [makeEmbed("LIGHTING TOWN | الشكاوى", "اضغط الزر لفتح قناة شكوى خاصة.", 0xC0392B)], components: [new ActionRowBuilder().addComponents(button("complaint_open", "تقديم شكوى", ButtonStyle.Danger, "📩"))] });
  await t.send({ embeds: [makeEmbed("LIGHTING TOWN | الدعم الفني", "اضغط الزر لفتح تذكرة دعم خاصة.", 0x243B5A)], components: [new ActionRowBuilder().addComponents(button("ticket_open", "فتح تذكرة", ButtonStyle.Primary, "🎫"))] });
}
function lawsPanel() {
  return {
    embeds: [makeEmbed("╭・⚙️・إدارة قوانين LIGHTING TOWN・╮", "اختر العملية المطلوبة: إضافة قانون، حذف قانون، عرض الأقسام أو نشر القوانين.")],
    components: [
      new ActionRowBuilder().addComponents(
        button("laws_publish", "نشر القوانين", ButtonStyle.Success, "📜"),
        button("laws_add", "إضافة قانون", ButtonStyle.Primary, "➕"),
        button("laws_delete", "حذف قانون", ButtonStyle.Danger, "🗑️")
      ),
      new ActionRowBuilder().addComponents(button("laws_list", "عرض الأقسام", ButtonStyle.Secondary, "📚"))
    ]
  };
}
function lawEmbed(section) {
  const body = section.laws.length ? section.laws.map((x, i) => "**" + (i + 1) + ".** " + x).join("\n\n") : "لا توجد قوانين مضافة لهذا القسم حاليًا.";
  return makeEmbed("╭・📜・" + section.name + "・╮", section.description + "\n\n━━━━━━━━━━━━━━━━\n\n" + body);
}
async function publishLaws(guild) {
  const channel = await guild.channels.fetch(db.config.lawsChannelId).catch(() => null);
  if (!channel) throw new Error("قناة القوانين غير موجودة. نفّذ /setup.");
  for (const section of db.laws) await channel.send({ embeds: [lawEmbed(section)] });
}
async function createCase(i, type, subject, details) {
  const categoryId = type === "ticket" ? db.config.ticketCategoryId : db.config.complaintCategoryId;
  if (!categoryId) throw new Error("نفّذ /setup أولاً.");
  const store = type === "ticket" ? db.tickets : db.complaints;
  const old = Object.values(store).find(x => x.userId === i.user.id && x.status === "open");
  if (old) return await i.guild.channels.fetch(old.channelId).catch(() => null);
  const category = await i.guild.channels.fetch(categoryId);
  const channel = await i.guild.channels.create({
    name: (type === "ticket" ? "دعم-" : "شكوى-") + i.user.id.slice(-6),
    type: ChannelType.GuildText, parent: category.id,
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
  const row = new ActionRowBuilder().addComponents(button("case_close_" + type + "_" + channel.id, "إغلاق الحالة", ButtonStyle.Danger, "🔒"));
  await channel.send({ content: "<@" + i.user.id + "> <@&" + db.config.staffRoleId + ">",
    embeds: [makeEmbed(type === "ticket" ? "تذكرة دعم فني" : "شكوى جديدة", "**الموضوع:** " + subject + "\n\n**التفاصيل:**\n" + details)],
    components: [row] });
  return channel;
}

const commands = [
  new SlashCommandBuilder().setName("setup").setDescription("إعداد أنظمة LIGHTING TOWN").setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("panels").setDescription("إرسال لوحات الخدمات").setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("laws").setDescription("لوحة إدارة قوانين LIGHTING TOWN").setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("send-message").setDescription("إرسال رسالة مخصصة إلى قناة").setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(o => o.setName("channel").setDescription("القناة التي ستُنشر فيها الرسالة").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addStringOption(o => o.setName("title").setDescription("عنوان الرسالة").setRequired(true).setMaxLength(256))
    .addStringOption(o => o.setName("text").setDescription("نص الرسالة").setRequired(true).setMaxLength(4000))
    .addStringOption(o => o.setName("color").setDescription("لون الشريط بصيغة HEX مثل #C9A227"))
    .addStringOption(o => o.setName("image").setDescription("رابط صورة اختياري").setMaxLength(500)),
  new SlashCommandBuilder().setName("sector").setDescription("إدارة القطاعات والوظائف والرتب").setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sc => sc.setName("add").setDescription("إضافة قطاع").addStringOption(o => o.setName("name").setDescription("اسم القطاع").setRequired(true)))
    .addSubcommand(sc => sc.setName("job").setDescription("إضافة وظيفة إلى قطاع").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("name").setDescription("اسم الوظيفة").setRequired(true)))
    .addSubcommand(sc => sc.setName("rank").setDescription("إضافة رتبة إلى وظيفة").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("job").setDescription("اسم الوظيفة").setRequired(true)).addStringOption(o => o.setName("name").setDescription("اسم الرتبة").setRequired(true)))
    .addSubcommand(sc => sc.setName("manager").setDescription("تعيين مسؤول للقطاع").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addUserOption(o => o.setName("user").setDescription("عضو السيرفر المسؤول").setRequired(true)))
    .addSubcommand(sc => sc.setName("job-manager").setDescription("تعيين مسؤول لوظيفة").addStringOption(o => o.setName("sector").setDescription("اسم القطاع").setRequired(true)).addStringOption(o => o.setName("job").setDescription("اسم الوظيفة").setRequired(true)).addUserOption(o => o.setName("user").setDescription("عضو السيرفر المسؤول").setRequired(true)))
    .addSubcommand(sc => sc.setName("list").setDescription("عرض القطاعات والوظائف والرتب"))
].map(x => x.toJSON());
async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(TOKEN);
  const applicationId = client.application.id;
  if (GUILD_ID) await rest.put(Routes.applicationGuildCommands(applicationId, GUILD_ID), { body: commands });
  else await rest.put(Routes.applicationCommands(applicationId), { body: commands });
}

client.once("ready", async () => {
  console.log("LIGHTING TOWN BOT online: " + client.user.tag);
  try { await registerCommands(); console.log("Slash commands registered."); }
  catch (e) { console.error("Command registration failed:", e); }
});

client.on("interactionCreate", async i => {
  try {
    if (i.isChatInputCommand()) {
      if (!isAdmin(i)) return i.reply({ content: "هذا الأمر للإدارة فقط.", ephemeral: true });
      if (i.commandName === "setup") { await i.deferReply({ ephemeral: true }); return i.editReply(await setupServer(i.guild)); }
      if (i.commandName === "panels") { await i.deferReply({ ephemeral: true }); await sendPanels(i.guild); return i.editReply("تم إرسال لوحات الخدمات."); }
      if (i.commandName === "laws") return i.reply({ ...lawsPanel(), ephemeral: true });
      if (i.commandName === "send-message") {
        const channel = i.options.getChannel("channel", true);
        const title = i.options.getString("title", true);
        const text = i.options.getString("text", true);
        const colorInput = i.options.getString("color") || "#C9A227";
        const image = i.options.getString("image");
        const hex = colorInput.replace(/^#/, "");
        if (!/^[0-9A-Fa-f]{6}$/.test(hex)) return i.reply({ content: "اللون غير صحيح. استخدم HEX مثل #C9A227.", ephemeral: true });
        const embed = new EmbedBuilder().setColor(parseInt(hex, 16)).setTitle(title).setDescription(text).setFooter({ text: "LIGHTING TOWN" }).setTimestamp();
        if (image) {
          if (!/^https?:\/\//i.test(image)) return i.reply({ content: "رابط الصورة يجب أن يبدأ بـ https:// أو http://", ephemeral: true });
          embed.setImage(image);
        }
        await channel.send({ embeds: [embed] });
        return i.reply({ content: "تم إرسال الرسالة إلى " + channel + ".", ephemeral: true });
      }
      if (i.commandName === "sector") {
        const action = i.options.getSubcommand();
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
          saveDatabase();
          return i.reply({ content: "تم تعيين " + user + " مسؤولًا عن قطاع **" + sectorName + "**.", ephemeral: true });
        }
        if (action === "job-manager") {
          const jobName = i.options.getString("job", true), user = i.options.getUser("user", true);
          if (!sector.jobs[jobName]) return i.reply({ content: "الوظيفة غير موجودة داخل القطاع المحدد.", ephemeral: true });
          sector.jobs[jobName].managerIds ||= [];
          if (!sector.jobs[jobName].managerIds.includes(user.id)) sector.jobs[jobName].managerIds.push(user.id);
          saveDatabase();
          return i.reply({ content: "تم تعيين " + user + " مسؤولًا عن وظيفة **" + jobName + "** في قطاع **" + sectorName + "**.", ephemeral: true });
        }
      }
    }
    if (i.isButton()) {
      const id = i.customId;
      if (id.startsWith("laws_") && !isAdmin(i)) return i.reply({ content: "هذه اللوحة مخصصة للإدارة.", ephemeral: true });
      if (id === "laws_add") return i.showModal(makeModal("law_add_modal", "إضافة قانون", [
        ["section", "رقم القسم من 1 إلى 9"], ["law", "نص القانون", TextInputStyle.Paragraph, 1500]
      ]));
      if (id === "laws_delete") return i.showModal(makeModal("law_delete_modal", "حذف قانون", [
        ["section", "رقم القسم من 1 إلى 9"], ["number", "رقم القانون داخل القسم"]
      ]));
      if (id === "laws_list") return i.reply({ embeds: [makeEmbed("أقسام القوانين", db.laws.map((x, n) => "**" + (n + 1) + ". " + x.name + "** — " + x.laws.length + " قانون").join("\n"))], ephemeral: true });
      if (id === "laws_publish") { await i.deferReply({ ephemeral: true }); await publishLaws(i.guild); return i.editReply("تم نشر القوانين في قناة القوانين."); }
      if (id === "activation_open") return i.showModal(makeModal("activation_modal", "طلب التفعيل", [["character", "اسم الشخصية"], ["age", "العمر"]]));
      if (id === "complaint_open") return i.showModal(makeModal("complaint_modal", "تقديم شكوى", [["subject", "موضوع الشكوى"], ["details", "تفاصيل الشكوى", TextInputStyle.Paragraph, 1500]]));
      if (id === "ticket_open") return i.showModal(makeModal("ticket_modal", "طلب دعم فني", [["subject", "نوع المشكلة"], ["details", "اشرح المشكلة", TextInputStyle.Paragraph, 1500]]));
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
      if (id.startsWith("activation_accept_") || id.startsWith("activation_reject_")) {
        if (!isAdmin(i)) return i.reply({ content: "هذه العملية للإدارة فقط.", ephemeral: true });
        const accepted = id.startsWith("activation_accept_"), userId = id.split("_").pop();
        const member = await i.guild.members.fetch(userId).catch(() => null);
        if (!member) return i.reply({ content: "تعذر العثور على العضو.", ephemeral: true });
        if (accepted && db.config.memberRoleId) await member.roles.add(db.config.memberRoleId);
        await i.update({ embeds: [makeEmbed(accepted ? "تم قبول التفعيل" : "تم رفض التفعيل", "العضو: <@" + userId + ">\nبواسطة: <@" + i.user.id + ">")], components: [] });
        await member.send(accepted ? "تم قبول طلب تفعيلك في LIGHTING TOWN." : "نعتذر، تم رفض طلب تفعيلك في LIGHTING TOWN.").catch(() => {});
        return;
      }
    }

    if (i.isModalSubmit()) {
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

client.login(TOKEN);
