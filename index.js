
const {
  Client,
  GatewayIntentBits,
  PermissionsBitField,
  ChannelType,
  SlashCommandBuilder,
  REST,
  Routes,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits
} = require("discord.js");

const fs = require("fs");

// =====================================
// LIGHTING TOWN BOT - VERSION 2.0
// =====================================

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

if (!TOKEN || !CLIENT_ID || !GUILD_ID) {
  throw new Error("Missing bot environment variables.");
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

// =====================================
// DATABASE
// =====================================

const DB_FILE = "./database.json";

function loadDatabase() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({
      members: {},
      applications: {},
      complaints: {},
      tickets: {},
      nextMemberId: 1
    }, null, 2));
  }

  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

let db = loadDatabase();

function saveDatabase() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

// =====================================
// COMMANDS
// =====================================

const commands = [
  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("إعداد أنظمة LIGHTING TOWN")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    ),

  new SlashCommandBuilder()
    .setName("panels")
    .setDescription("إرسال لوحات الخدمات")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
].map(command => command.toJSON());

// =====================================
// REGISTER COMMANDS
// =====================================

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(TOKEN);

  await rest.put(
    Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
    { body: commands }
  );

  console.log("Commands registered.");
}

// =====================================
// HELPERS
// =====================================

function isAdmin(interaction) {
  return interaction.memberPermissions?.has(
    PermissionFlagsBits.Administrator
  );
}

function makeEmbed(title, description, color = 0xC9A227) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: "LIGHTING TOWN SYSTEM" })
    .setTimestamp();
}

async function findOrCreateRole(guild, name, color) {
  let role = guild.roles.cache.find(r => r.name === name);

  if (!role) {
    role = await guild.roles.create({
      name,
      color,
      reason: "LIGHTING TOWN setup"
    });
  }

  return role;
}

async function findOrCreateCategory(guild, name, overwrites) {
  let category = guild.channels.cache.find(
    c => c.name === name && c.type === ChannelType.GuildCategory
  );

  if (!category) {
    category = await guild.channels.create({
      name,
      type: ChannelType.GuildCategory,
      permissionOverwrites: overwrites
    });
  }

  return category;
}

async function findOrCreateChannel(guild, name, category, overwrites) {
  let channel = guild.channels.cache.find(
    c => c.name === name &&
    c.parentId === category.id &&
    c.type === ChannelType.GuildText
  );

  if (!channel) {
    channel = await guild.channels.create({
      name,
      type: ChannelType.GuildText,
      parent: category.id,
      permissionOverwrites: overwrites
    });
  }

  return channel;
}

function staffPermissions(guild, staffRole) {
  return [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel]
    },
    {
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageChannels
      ]
    },
    {
      id: staffRole.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory
      ]
    }
  ];
}

// =====================================
// SERVER SETUP
// =====================================

async function setupServer(guild) {
  await guild.roles.fetch();

  const memberRole = await findOrCreateRole(
    guild, "أعضاء", 0xC9A227
  );

  const staffRole = await findOrCreateRole(
    guild, "فريق الدعم", 0x3498DB
  );

  const adminRole = await findOrCreateRole(
    guild, "إدارة النظام", 0xC0392B
  );

  const publicPermissions = [
    {
      id: guild.roles.everyone.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory
      ],
      deny: [PermissionFlagsBits.SendMessages]
    },
    {
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks
      ]
    }
  ];

  const privatePermissions = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel]
    },
    {
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageChannels
      ]
    },
    {
      id: adminRole.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory
      ]
    },
    {
      id: staffRole.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory
      ]
    }
  ];

  const publicCategory = await findOrCreateCategory(
    guild, "خدمات الأعضاء", publicPermissions
  );

  const adminCategory = await findOrCreateCategory(
    guild, "إدارة LIGHTING TOWN", privatePermissions
  );

  const complaintCategory = await findOrCreateCategory(
    guild, "الشكاوى الخاصة", privatePermissions
  );

  const ticketCategory = await findOrCreateCategory(
    guild, "تذاكر الدعم الفني", privatePermissions
  );

  await findOrCreateChannel(
    guild, "التفعيل", publicCategory, publicPermissions
  );

  await findOrCreateChannel(
    guild, "الشكاوى", publicCategory, publicPermissions
  );

  await findOrCreateChannel(
    guild, "الدعم-الفني", publicCategory, publicPermissions
  );

  await findOrCreateChannel(
    guild, "طلبات-التفعيل", adminCategory, privatePermissions
  );

  await findOrCreateChannel(
    guild, "سجل-الأعضاء", adminCategory, privatePermissions
  );

  await findOrCreateChannel(
    guild, "سجل-الإدارة", adminCategory, privatePermissions
  );

  db.config = {
    memberRoleId: memberRole.id,
    staffRoleId: staffRole.id,
    adminRoleId: adminRole.id,
    complaintCategoryId: complaintCategory.id,
    ticketCategoryId: ticketCategory.id
  };

  saveDatabase();

  return "تم إعداد جميع أقسام LIGHTING TOWN.";
}

// =====================================
// SERVICE PANELS
// =====================================

async function sendPanels(guild) {
  const activation = guild.channels.cache.find(
    c => c.name === "التفعيل" && c.type === ChannelType.GuildText
  );

  const complaints = guild.channels.cache.find(
    c => c.name === "الشكاوى" && c.type === ChannelType.GuildText
  );

  const support = guild.channels.cache.find(
    c => c.name === "الدعم-الفني" && c.type === ChannelType.GuildText
  );

  if (!activation || !complaints || !support) {
    throw new Error("استخدم /setup أولاً.");
  }

  const activationRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("activation_open")
      .setLabel("طلب تفعيل")
      .setStyle(ButtonStyle.Success)
  );

  const complaintRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("complaint_open")
      .setLabel("تقديم شكوى")
      .setStyle(ButtonStyle.Danger)
  );

  const ticketRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket_open")
      .setLabel("فتح تذكرة")
      .setStyle(ButtonStyle.Primary)
  );

  await activation.send({
    embeds: [
      makeEmbed(
        "LIGHTING TOWN | التفعيل",
        "للانضمام إلى السيرفر، اضغط الزر أدناه وأرسل طلبك."
      )
    ],
    components: [activationRow]
  });

  await complaints.send({
    embeds: [
      makeEmbed(
        "LIGHTING TOWN | الشكاوى",
        "يمكنك تقديم شكوى للإدارة. سيتم إنشاء قناة خاصة لا يراها بقية الأعضاء.",
        0xC0392B
      )
    ],
    components: [complaintRow]
  });

  await support.send({
    embeds: [
      makeEmbed(
        "LIGHTING TOWN | الدعم الفني",
        "هل تواجه مشكلة؟ افتح تذكرة خاصة للتواصل مع فريق الدعم.",
        0x3498DB
      )
    ],
    components: [ticketRow]
  });
}

// =====================================
// ACTIVATION FORM
// =====================================

function activationModal() {
  const modal = new ModalBuilder()
    .setCustomId("activation_modal")
    .setTitle("طلب التفعيل");

  const name = new TextInputBuilder()
    .setCustomId("name")
    .setLabel("الاسم")
    .setStyle(TextInputStyle.Short)
    .setMaxLength(60)
    .setRequired(true);

  const reason = new TextInputBuilder()
    .setCustomId("reason")
    .setLabel("سبب الانضمام")
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(1000)
    .setRequired(true);

  modal.addComponents(
    new ActionRowBuilder().addComponents(name),
    new ActionRowBuilder().addComponents(reason)
  );

  return modal;
}

// =====================================
// COMPLAINT FORM
// =====================================

function complaintModal() {
  const modal = new ModalBuilder()
    .setCustomId("complaint_modal")
    .setTitle("تقديم شكوى");

  const person = new TextInputBuilder()
    .setCustomId("person")
    .setLabel("الشخص المعني بالشكوى")
    .setStyle(TextInputStyle.Short)
    .setMaxLength(100)
    .setRequired(true);

  const details = new TextInputBuilder()
    .setCustomId("details")
    .setLabel("تفاصيل الشكوى")
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(1500)
    .setRequired(true);

  modal.addComponents(
    new ActionRowBuilder().addComponents(person),
    new ActionRowBuilder().addComponents(details)
  );

  return modal;
}

// =====================================
// TICKET FORM
// =====================================

function ticketModal() {
  const modal = new ModalBuilder()
    .setCustomId("ticket_modal")
    .setTitle("طلب دعم فني");

  const subject = new TextInputBuilder()
    .setCustomId("subject")
    .setLabel("نوع المشكلة")
    .setStyle(TextInputStyle.Short)
    .setMaxLength(100)
    .setRequired(true);

  const details = new TextInputBuilder()
    .setCustomId("details")
    .setLabel("اشرح المشكلة")
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(1500)
    .setRequired(true);

  modal.addComponents(
    new ActionRowBuilder().addComponents(subject),
    new ActionRowBuilder().addComponents(details)
  );

  return modal;
}

// =====================================
// PRIVATE CHANNEL CREATION
// =====================================

async function createPrivateCase(
  guild, user, type, subject, details, categoryId
) {
  const category = guild.channels.cache.get(categoryId);

  if (!category) {
    throw new Error("القسم الخاص غير موجود. أعد تنفيذ /setup.");
  }

  const existing = Object.values(
    type === "ticket" ? db.tickets : db.complaints
  ).find(item =>
    item.userId === user.id && item.status === "open"
  );

  if (existing) return null;

  const number = Date.now().toString().slice(-7);
  const prefix = type === "ticket" ? "ticket" : "complaint";

  const channel = await guild.channels.create({
    name: `${prefix}-${number}`,
    type: ChannelType.GuildText,
    parent: category.id,
    permissionOverwrites: [
      {
        id: guild.roles.everyone.id,
        deny: [PermissionFlagsBits.ViewChannel]
      },
      {
        id: user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles
        ]
      },
      {
        id: client.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.ManageChannels
        ]
      },
      {
        id: db.config.staffRoleId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory
        ]
      },
      {
        id: db.config.adminRoleId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory
        ]
      }
    ]
  });

  const record = {
    userId: user.id,
    channelId: channel.id,
    subject,
    details,
    status: "open",
    createdAt: new Date().toISOString()
  };

  if (type === "ticket") {
    db.tickets[channel.id] = record;
  } else {
    db.complaints[channel.id] = record;
  }

  saveDatabase();

  const closeButton = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`close_${type}_${channel.id}`)
      .setLabel("إغلاق")
      .setStyle(ButtonStyle.Danger)
  );

  await channel.send({
    content: `<@${user.id}> <@&${db.config.staffRoleId}>`,
    embeds: [
      makeEmbed(
        type === "ticket" ? "تذكرة دعم فني" : "شكوى جديدة",
        `**الموضوع:** ${subject}\n\n**التفاصيل:**\n${details}`,
        type === "ticket" ? 0x3498DB : 0xC0392B
      )
    ],
    components: [closeButton]
  });

  return channel;
}

// =====================================
// READY
// =====================================

client.once("ready", async () => {
  console.log(`LIGHTING TOWN ONLINE: ${client.user.tag}`);

  try {
    await registerCommands();
  } catch (error) {
    console.error("Command registration error:", error);
  }
});

// =====================================
// INTERACTION HANDLER
// =====================================

client.on("interactionCreate", async interaction => {
  try {

    // COMMANDS

    if (interaction.isChatInputCommand()) {
      if (!isAdmin(interaction)) {
        return interaction.reply({
          content: "هذا الأمر للإدارة فقط.",
          ephemeral: true
        });
      }

      if (interaction.commandName === "setup") {
        await interaction.deferReply({ ephemeral: true });

        const result = await setupServer(interaction.guild);

        return interaction.editReply(result);
      }

      if (interaction.commandName === "panels") {
        await interaction.deferReply({ ephemeral: true });

        await sendPanels(interaction.guild);

        return interaction.editReply(
          "تم إرسال لوحات التفعيل والشكاوى والدعم الفني."
        );
      }
    }

    // BUTTONS

    if (interaction.isButton()) {

      if (interaction.customId === "activation_open") {
        return interaction.showModal(activationModal());
      }

      if (interaction.customId === "complaint_open") {
        return interaction.showModal(complaintModal());
      }

      if (interaction.customId === "ticket_open") {
        return interaction.showModal(ticketModal());
      }

      // APPROVE OR REJECT

      if (
        interaction.customId.startsWith("approve_") ||
        interaction.customId.startsWith("reject_")
      ) {
        if (!isAdmin(interaction)) {
          return interaction.reply({
            content: "هذا الإجراء للإدارة فقط.",
            ephemeral: true
          });
        }

        const [action, userId] = interaction.customId.split("_");
        const application = db.applications[userId];

        if (!application || application.status !== "pending") {
          return interaction.reply({
            content: "الطلب غير موجود أو تمت معالجته.",
            ephemeral: true
          });
        }

        const member = await interaction.guild.members.fetch(userId);

        if (action === "approve") {
          const role = interaction.guild.roles.cache.get(
            db.config.memberRoleId
          );

          if (!role) {
            return interaction.reply({
              content: "رتبة الأعضاء غير موجودة.",
              ephemeral: true
            });
          }

          await member.roles.add(role);

          const memberId = String(db.nextMemberId++)
            .padStart(8, "0");

          db.members[userId] = {
            name: application.name,
            memberId,
            joinedAt: new Date().toISOString()
          };

          application.status = "approved";
          application.memberId = memberId;

          await member.send(
            `تم قبول طلبك في LIGHTING TOWN.\nرقم عضويتك: ${memberId}`
          ).catch(() => {});

        } else {
          application.status = "rejected";

          await member.send(
            "تم رفض طلب التفعيل. يمكنك التواصل مع الإدارة."
          ).catch(() => {});
        }

        saveDatabase();

        return interaction.update({
          content: action === "approve"
            ? "تم قبول الطلب."
            : "تم رفض الطلب.",
          embeds: interaction.message.embeds,
          components: []
        });
      }

      // CLOSE CASE

      if (interaction.customId.startsWith("close_")) {
        const parts = interaction.customId.split("_");
        const type = parts[1];
        const channelId = parts.slice(2).join("_");

        const record = type === "ticket"
          ? db.tickets[channelId]
          : db.complaints[channelId];

        if (!record || record.status !== "open") {
          return interaction.reply({
            content: "هذه الحالة مغلقة بالفعل.",
            ephemeral: true
          });
        }

        const isOwner = interaction.user.id === record.userId;

        if (!isOwner && !isAdmin(interaction) &&
            !interaction.member.roles.cache.has(db.config.staffRoleId)) {
          return interaction.reply({
            content: "ليس لديك صلاحية إغلاق هذه الحالة.",
            ephemeral: true
          });
        }

        record.status = "closed";
        record.closedAt = new Date().toISOString();
        saveDatabase();

        const channel = interaction.channel;

        await channel.permissionOverwrites.edit(
          record.userId,
          {
            ViewChannel: false,
            SendMessages: false
          }
        );

        await interaction.update({
          content: "تم إغلاق الحالة. أصبحت القناة متاحة للإدارة فقط.",
          components: []
        });

        await channel.setName(
          `closed-${type}-${channel.id.slice(-5)}`
        );

        return;
      }
    }

    // MODAL SUBMISSIONS

    if (interaction.isModalSubmit()) {

      // ACTIVATION

      if (interaction.customId === "activation_modal") {
        const name = interaction.fields.getTextInputValue("name");
        const reason = interaction.fields.getTextInputValue("reason");

        if (db.applications[interaction.user.id]?.status === "pending") {
          return interaction.reply({
            content: "لديك طلب تفعيل قيد المراجعة بالفعل.",
            ephemeral: true
          });
        }

        db.applications[interaction.user.id] = {
          name,
          reason,
          status: "pending",
          createdAt: new Date().toISOString()
        };

        saveDatabase();

        const channel = interaction.guild.channels.cache.find(
          c => c.name === "طلبات-التفعيل"
        );

        if (!channel) {
          return interaction.reply({
            content: "قناة الطلبات غير موجودة. تواصل مع الإدارة.",
            ephemeral: true
          });
        }

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`approve_${interaction.user.id}`)
            .setLabel("قبول")
            .setStyle(ButtonStyle.Success),

          new ButtonBuilder()
            .setCustomId(`reject_${interaction.user.id}`)
            .setLabel("رفض")
            .setStyle(ButtonStyle.Danger)
        );

        await channel.send({
          embeds: [
            makeEmbed(
              "طلب تفعيل جديد",
              `**العضو:** <@${interaction.user.id}>\n` +
              `**الاسم:** ${name}\n` +
              `**سبب الانضمام:** ${reason}`
            )
          ],
          components: [row]
        });

        return interaction.reply({
          content: "تم إرسال طلبك للإدارة بنجاح.",
          ephemeral: true
        });
      }

      // COMPLAINT

      if (interaction.customId === "complaint_modal") {
        await interaction.deferReply({ ephemeral: true });

        const person = interaction.fields.getTextInputValue("person");
        const details = interaction.fields.getTextInputValue("details");

        const channel = await createPrivateCase(
          interaction.guild,
          interaction.user,
          "complaint",
          person,
          details,
          db.config.complaintCategoryId
        );

        if (!channel) {
          return interaction.editReply(
            "لديك شكوى مفتوحة بالفعل. استخدم قناتها الحالية."
          );
        }

        return interaction.editReply(
          `تم فتح شكوى خاصة بك: ${channel}`
        );
      }

      // SUPPORT TICKET

      if (interaction.customId === "ticket_modal") {
        await interaction.deferReply({ ephemeral: true });

        const subject = interaction.fields.getTextInputValue("subject");
        const details = interaction.fields.getTextInputValue("details");

        const channel = await createPrivateCase(
          interaction.guild,
          interaction.user,
          "ticket",
          subject,
          details,
          db.config.ticketCategoryId
        );

        if (!channel) {
          return interaction.editReply(
            "لديك تذكرة مفتوحة بالفعل. استخدم قناتها الحالية."
          );
        }

        return interaction.editReply(
          `تم فتح تذكرة الدعم الفني: ${channel}`
        );
      }
    }

  } catch (error) {
    console.error("Interaction error:", error);

    if (
      interaction.isRepliable() &&
      !interaction.replied &&
      !interaction.deferred
    ) {
      await interaction.reply({
        content: "حدث خطأ. يرجى التواصل مع الإدارة.",
        ephemeral: true
      }).catch(() => {});
    }
  }
});

// =====================================
// START
// =====================================

client.login(TOKEN);

  }
}
const {
  Client, GatewayIntentBits, PermissionFlagsBits,
  ChannelType, SlashCommandBuilder, REST, Routes,
  EmbedBuilder, ActionRowBuilder, ButtonBuilder,
  ButtonStyle, ModalBuilder, TextInputBuilder,
  TextInputStyle
} = require("discord.js");

const fs = require("fs");

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

if (!TOKEN || !CLIENT_ID || !GUILD_ID) {
  throw new Error("تأكد من متغيرات DISCORD_TOKEN و CLIENT_ID و GUILD_ID");
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

const DB_FILE = "./database.json";

const DEFAULT_LAWS = [
  {
    name: "التعريفات العامة",
    description: "التعريفات والمصطلحات المعتمدة في LIGHTING TOWN.",
    laws: []
  },
  {
    name: "قواعد الإجرام",
    description: "القواعد المنظمة للأعمال الإجرامية.",
    laws: []
  },
  {
    name: "قواعد السرقات",
    description: "القواعد المنظمة للسرقات.",
    laws: []
  },
  {
    name: "العسكرية + CIA",
    description: "الأنظمة العسكرية والاستخباراتية.",
    laws: []
  },
  {
    name: "المناطق الآمنة",
    description: "قواعد المناطق الآمنة.",
    laws: []
  },
  {
    name: "المراكز الحكومية",
    description: "قواعد المراكز والجهات الحكومية.",
    laws: []
  },
  {
    name: "المحكمة",
    description: "الأنظمة القضائية.",
    laws: []
  },
  {
    name: "المستشفى",
    description: "قواعد المستشفى والخدمات الطبية.",
    laws: []
  },
  {
    name: "قواعد التفاوض",
    description: "الأنظمة المنظمة للتفاوض.",
    laws: []
  }
];

function loadDatabase() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({
      members: {},
      applications: {},
      complaints: {},
      tickets: {},
      laws: DEFAULT_LAWS,
      nextMemberId: 1
    }, null, 2));
  }

  const data = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  data.laws ??= DEFAULT_LAWS;
  data.members ??= {};
  data.applications ??= {};
  data.complaints ??= {};
  data.tickets ??= {};
  data.nextMemberId ??= 1;
  return data;
}

let db = loadDatabase();

function saveDatabase() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function isAdmin(interaction) {
  return interaction.memberPermissions?.has(
    PermissionFlagsBits.Administrator
  );
}

function makeEmbed(title, description, color = 0xC9A227) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: "LIGHTING TOWN" })
    .setTimestamp();
}

const commands = [
  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("إعداد أنظمة LIGHTING TOWN")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName("panels")
    .setDescription("إرسال لوحات الخدمات")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName("laws")
    .setDescription("إدارة ونشر قوانين LIGHTING TOWN")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
].map(command => command.toJSON());

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(TOKEN);
  await rest.put(
    Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
    { body: commands }
  );
}

function lawEmbed(section) {
  const text = section.laws.length
    ? section.laws.map((law, i) => `**${i + 1}.** ${law}`).join("\n\n")
    : "لا توجد قوانين مضافة لهذا القسم حاليًا.";

  return new EmbedBuilder()
    .setColor(0xC9A227)
    .setTitle(`╭・📜・${section.name}・╮`)
    .setDescription(`${section.description}\n\n${text}`)
    .setFooter({ text: "LIGHTING TOWN | القوانين والأنظمة" })
    .setTimestamp();
}
async function findOrCreateRole(guild, name, color) {
  let role = guild.roles.cache.find(r => r.name === name);
  if (!role) {
    role = await guild.roles.create({
      name,
      color,
      reason: "LIGHTING TOWN setup"
    });
  }
  return role;
}

async function findOrCreateCategory(guild, name, overwrites) {
  let category = guild.channels.cache.find(
    c => c.name === name && c.type === ChannelType.GuildCategory
  );

  if (!category) {
    category = await guild.channels.create({
      name,
      type: ChannelType.GuildCategory,
      permissionOverwrites: overwrites
    });
  }
  return category;
}

async function findOrCreateChannel(guild, name, category, overwrites) {
  let channel = guild.channels.cache.find(
    c => c.name === name &&
    c.parentId === category.id &&
    c.type === ChannelType.GuildText
  );

  if (!channel) {
    channel = await guild.channels.create({
      name,
      type: ChannelType.GuildText,
      parent: category.id,
      permissionOverwrites: overwrites
    });
  }
  return channel;
}

async function setupServer(guild) {
  const memberRole = await findOrCreateRole(guild, "أعضاء", 0xC9A227);
  const staffRole = await findOrCreateRole(guild, "فريق الدعم", 0x3498DB);
  const adminRole = await findOrCreateRole(guild, "إدارة النظام", 0xC0392B);

  const privatePermissions = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel]
    },
    {
      id: client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageChannels
      ]
    },
    {
      id: adminRole.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory
      ]
    },
    {
      id: staffRole.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory
      ]
    }
  ];

  const publicPermissions = [
    {
      id: guild.roles.everyone.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory
      ],
      deny: [PermissionFlagsBits.SendMessages]
    },
    {
      id: client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks
      ]
    }
  ];

  const publicCategory = await findOrCreateCategory(
    guild, "خدمات الأعضاء", publicPermissions
  );

  const adminCategory = await findOrCreateCategory(
    guild, "إدارة LIGHTING TOWN", privatePermissions
  );

  const complaintCategory = await findOrCreateCategory(
    guild, "الشكاوى الخاصة", privatePermissions
  );

  const ticketCategory = await findOrCreateCategory(
    guild, "تذاكر الدعم الفني", privatePermissions
  );

  for (const name of ["التفعيل", "الشكاوى", "الدعم-الفني"]) {
    await findOrCreateChannel(guild, name, publicCategory, publicPermissions);
  }

  for (const name of ["طلبات-التفعيل", "سجل-الأعضاء", "سجل-الإدارة"]) {
    await findOrCreateChannel(guild, name, adminCategory, privatePermissions);
  }

  const lawsChannel = await findOrCreateChannel(
    guild, "القوانين", publicCategory, publicPermissions
  );

  db.config = {
    memberRoleId: memberRole.id,
    staffRoleId: staffRole.id,
    adminRoleId: adminRole.id,
    complaintCategoryId: complaintCategory.id,
    ticketCategoryId: ticketCategory.id,
    lawsChannelId: lawsChannel.id
  };

  saveDatabase();
  return "تم إعداد أقسام LIGHTING TOWN.";
}

// نافذة إضافة قانون
function addLawModal() {
  const modal = new ModalBuilder()
    .setCustomId("law_add_modal")
    .setTitle("إضافة قانون");

  const section = new TextInputBuilder()
    .setCustomId("section")
    .setLabel("رقم القسم من 1 إلى 9")
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(1);

  const law = new TextInputBuilder()
    .setCustomId("law")
    .setLabel("نص القانون")
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true)
    .setMaxLength(1500);

  modal.addComponents(
    new ActionRowBuilder().addComponents(section),
    new ActionRowBuilder().addComponents(law)
  );

  return modal;
}

// نافذة حذف قانون
function deleteLawModal() {
  const modal = new ModalBuilder()
    .setCustomId("law_delete_modal")
    .setTitle("حذف قانون");

  const section = new TextInputBuilder()
    .setCustomId
// إنشاء لوحة إدارة القوانين
function lawsControlPanel() {
  const embed = makeEmbed(
    "╭・⚙️・إدارة قوانين LIGHTING TOWN・╮",
    "اختر العملية التي تريد تنفيذها من الأزرار التالية."
  );

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("laws_publish")
      .setLabel("نشر القوانين")
      .setEmoji("📜")
      .setStyle(ButtonStyle.Success),

    new ButtonBuilder()
      .setCustomId("laws_add")
      .setLabel("إضافة قانون")
      .setEmoji("➕")
      .setStyle(ButtonStyle.Primary),

    new ButtonBuilder()
      .setCustomId("laws_delete")
      .setLabel("حذف قانون")
      .setEmoji("🗑️")
      .setStyle(ButtonStyle.Danger)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("laws_list")
      .setLabel("عرض الأقسام")
      .setEmoji("📚")
      .setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row1, row2] };
}

// إنشاء لوحة الخدمات
function servicesPanel() {
  const embed = makeEmbed(
    "╭・🌟・LIGHTING TOWN・╮",
    "مرحبًا بك في خدمات المدينة.\nاختر الخدمة المناسبة من الأزرار."
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("service_activation")
      .setLabel("التفعيل")
      .setEmoji("✅")
      .setStyle(ButtonStyle.Success),

    new ButtonBuilder()
      .setCustomId("service_complaint")
      .setLabel("شكوى")
      .setEmoji("📩")
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId("service_ticket")
      .setLabel("الدعم الفني")
      .setEmoji("🎫")
      .setStyle(ButtonStyle.Primary)
  );

  return { embeds: [embed], components: [row] };
}

// إنشاء نافذة طلب التفعيل
function activationModal() {
  const modal = new ModalBuilder()
    .setCustomId("activation_modal")
    .setTitle("طلب التفعيل");

  const character = new TextInputBuilder()
    .setCustomId("character")
    .setLabel("اسم الشخصية")
    .setStyle(TextInputStyle.Short)
    .setRequired(true);

  const age = new TextInputBuilder()
    .setCustomId("age")
    .setLabel("العمر")
    .setStyle(TextInputStyle.Short)
    .setRequired(true);

  modal.addComponents(
    new ActionRowBuilder().addComponents(character),
    new ActionRowBuilder().addComponents(age)
  );

  return modal;
}

// إنشاء نافذة الشكوى
function complaintModal() {
  const modal = new ModalBuilder()
    .setCustomId("complaint_modal")
    .setTitle("تقديم شكوى");

  const subject = new TextInputBuilder()
    .setCustomId("subject")
    .setLabel("موضوع الشكوى")
    .setStyle(TextInputStyle.Short)
    .setRequired(true);

  const content = new TextInputBuilder()
    .setCustomId("content")
    .setLabel("اكتب الشكوى")
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true);

  modal.addComponents(
    new ActionRowBuilder().addComponents(subject),
    new ActionRowBuilder().addComponents(content)
  );

  return modal;
}

// إنشاء قناة خاصة
async function createPrivateChannel(guild, name, user, categoryId) {
  const permissions = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel]
    },
    {
      id: user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory
      ]
    },
    {
      id: client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ReadMessageHistory
      ]
    }
  ];

  const channel = await guild.channels.create({
    name,
    type: ChannelType.GuildText,
    parent: categoryId || undefined,
    permissionOverwrites: permissions
  });

  return channel;
}
// معالجة أوامر البوت
client.on("interactionCreate", async interaction => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "setup") {
        if (!isAdmin(interaction)) {
          return interaction.reply({
            content: "ليس لديك صلاحية استخدام هذا الأمر.",
            ephemeral: true
          });
        }

        await interaction.deferReply({ ephemeral: true });
        const result = await setupServer(interaction.guild);
        return interaction.editReply(result);
      }

      if (interaction.commandName === "panels") {
        if (!isAdmin(interaction)) {
          return interaction.reply({
            content: "ليس لديك صلاحية استخدام هذا الأمر.",
            ephemeral: true
          });
        }

        await interaction.reply({
          content: "تم إرسال لوحة الخدمات.",
          ephemeral: true
        });

        const channel = interaction.channel;
        await channel.send(servicesPanel());
        return;
      }

      if (interaction.commandName === "laws") {
        if (!isAdmin(interaction)) {
          return interaction.reply({
            content: "ليس لديك صلاحية استخدام هذا الأمر.",
            ephemeral: true
          });
        }

        return interaction.reply({
          ...lawsControlPanel(),
          ephemeral: true
        });
      }
    }

    // أزرار لوحة القوانين
    if (interaction.isButton()) {
      if (interaction.customId.startsWith("laws_") && !isAdmin(interaction)) {
        return interaction.reply({
          content: "هذه اللوحة مخصصة للإدارة.",
          ephemeral: true
        });
      }

      if (interaction.customId === "laws_add") {
        return interaction.showModal(addLawModal());
      }

      if (interaction.customId === "laws_delete") {
        return interaction.showModal(deleteLawModal());
      }

      if (interaction.customId === "laws_list") {
        const description = db.laws
          .map((section, i) => `**${i + 1}. ${section.name}** — ${section.laws.length} قانون`)
          .join("\n");

        return interaction.reply({
          embeds: [makeEmbed("أقسام القوانين", description)],
          ephemeral: true
        });
      }

      if (interaction.customId === "laws_publish") {
        const channelId = db.config?.lawsChannelId;
        const channel = channelId
          ? interaction.guild.channels.cache.get(channelId)
          : null;

        if (!channel) {
          return interaction.reply({
            content: "نفّذ /setup أولًا لتجهيز قناة القوانين.",
            ephemeral: true
          });
        }

        await interaction.deferReply({ ephemeral: true });
        await publishLaws(interaction.guild, channel);

        return interaction.editReply("تم نشر القوانين في قناة القوانين.");
      }

      if (interaction.customId === "service_activation") {
        return interaction.showModal(activationModal());
      }

      if (interaction.customId === "service_complaint") {
        return interaction.showModal(complaintModal());
      }

      if (interaction.customId === "service_ticket") {
        const categoryId = db.config?.ticketCategoryId;

        if (!categoryId) {
          return interaction.reply({
            content: "يجب على الإدارة تنفيذ /setup أولًا.",
            ephemeral: true
          });
        }

        await interaction.deferReply({ ephemeral: true });

        const channel = await createPrivateChannel(
          interaction.guild,
          `دعم-${interaction.user.username}`,
          interaction.user,
          categoryId
        );

        const closeRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("ticket_close")
            .setLabel("إغلاق التذكرة")
            .setEmoji("🔒")
            .setStyle(ButtonStyle.Danger)
        );

        await channel.send({
          content: `<@${interaction.user.id}>`,
          embeds: [
            makeEmbed(
              "🎫 تذكرة دعم LIGHTING TOWN",
              "اكتب مشكلتك هنا، وسيقوم فريق الدعم بمساعدتك."
            )
          ],
          components: [closeRow]
        });

        return interaction.editReply(`تم فتح تذكرتك: ${channel}`);
      }

      if (interaction.customId === "ticket_close") {
        if (
          !isAdmin(interaction) &&
          !interaction.member.roles.cache.has(db.config?.staffRoleId)
        ) {
          return interaction.reply({
            content: "ليس لديك صلاحية إغلاق هذه التذكرة.",
            ephemeral: true
          });
        }

        await interaction.reply("سيتم إغلاق التذكرة.");
        await interaction.channel.delete();
        return;
      }
    }

    // استقبال النماذج
    if (interaction.isModalSubmit()) {
      if (interaction.customId === "law_add_modal") {
        if (!isAdmin(interaction)) {
          return interaction.reply({
            content: "ليس لديك صلاحية.",
            ephemeral: true
          });
        }

        const sectionNumber = Number(
          interaction.fields.getTextInputValue("section")
        );

        const law = interaction.fields.getTextInputValue("law").trim();

        if (
          !Number.isInteger(sectionNumber) ||
          sectionNumber < 1 ||
          sectionNumber > db.laws.length ||
          !law
        ) {
          return interaction.reply({
            content: "رقم القسم أو نص القانون غير صحيح.",
            ephemeral: true
          });
        }

        db.laws[sectionNumber - 1].laws.push(law);
        saveDatabase();

        return interaction.reply({
          content: `تمت إضافة القانون إلى قسم ${db.laws[sectionNumber - 1].name}.`,
          ephemeral: true
        });
      }

      if (interaction.customId === "law_delete_modal") {
        if (!isAdmin(interaction)) {
          return interaction.reply({
            content: "ليس لديك صلاحية.",
            ephemeral: true
          });
        }

        const sectionNumber = Number(
          interaction.fields.getTextInputValue("section")
        );

        const lawNumber = Number(
          interaction.fields.getTextInputValue("number")
        );

        const section = db.laws[sectionNumber - 1];

        if (
          !section ||
          !Number.isInteger(lawNumber) ||
          lawNumber < 1 ||
          lawNumber > section.laws.length
        ) {
          return interaction.reply({
            content: "رقم القسم أو القانون غير صحيح.",
            ephemeral: true
          });
        }

        const removed = section.laws.splice(lawNumber - 1, 1);
        saveDatabase();

        return interaction.reply({
          content: `تم حذف القانون: ${removed[0]}`,
          ephemeral: true
        });
      }

      if (interaction.customId === "activation_modal") {
        await interaction.deferReply({ ephemeral: true });

        const character = interaction.fields.getTextInputValue("character");
        const age = interaction.fields.getTextInputValue("age");

        const reviewChannel = interaction.guild.channels.cache.find(
          channel => channel.name === "طلبات-التفعيل"
        );

        if (!reviewChannel) {
          return interaction.editReply("قناة طلبات التفعيل غير موجودة. نفّذ /setup.");
        }

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`activation_accept_${interaction.user.id}`)
            .setLabel("قبول")
            .setStyle(ButtonStyle.Success),

          new ButtonBuilder()
            .setCustomId(`activation_reject_${interaction.user.id}`)
            .setLabel("رفض")
            .setStyle(ButtonStyle.Danger)
        );

        await reviewChannel.send({
          embeds: [
            makeEmbed(
              "طلب تفعيل جديد",
              `العضو: <@${interaction.user.id}>\nالشخصية: ${character}\nالعمر: ${age}`
            )
          ],
          components: [row]
        });

        return interaction.editReply("تم إرسال طلب التفعيل للإدارة.");
      }

      if (interaction.customId === "complaint_modal") {
        await interaction.deferReply({ ephemeral: true });

        const subject = interaction.fields.getTextInputValue("subject");
        const content = interaction.fields.getTextInputValue("content");

        const categoryId = db.config?.complaintCategoryId;

        if (!categoryId) {
          return interaction.editReply("نفّذ /setup أولًا.");
        }

        const channel = await createPrivateChannel(
          interaction.guild,
          `شكوى-${interaction.user.username}`,
          interaction.user,
          categoryId
        );

        await channel.send({
          embeds: [
            makeEmbed(
              `شكوى: ${subject}`,
              `مقدم الشكوى: <@${interaction.user.id}>\n\n${content}`
            )
          ]
        });

        return interaction.editReply(`تم فتح قناة الشكوى: ${channel}`);
      }
    }
  } catch (error) {
    console.error("Interaction error:", error);

    if (interaction.deferred) {
      await interaction.editReply("حدث خطأ أثناء تنفيذ الطلب.").catch(() => {});
    } else if (interaction.replied) {
      await interaction.followUp({
        content: "حدث خطأ أثناء تنفيذ الطلب.",
        ephemeral: true
      }).catch(() => {});
    } else {
      await interaction.reply({
        content: "حدث خطأ أثناء تنفيذ الطلب.",
        ephemeral: true
      }).catch(() => {});
    }
  }
});
  // معالجة قبول ورفض طلبات التفعيل
client.on("interactionCreate", async interaction => {
  if (!interaction.isButton()) return;

  try {
    if (
      interaction.customId.startsWith("activation_accept_") ||
      interaction.customId.startsWith("activation_reject_")
    ) {
      if (!isAdmin(interaction)) {
        return interaction.reply({
          content: "هذه العملية مخصصة للإدارة فقط.",
          ephemeral: true
        });
      }

      const accepted = interaction.customId.startsWith("activation_accept_");
      const userId = interaction.customId.split("_").pop();

      const member = await interaction.guild.members.fetch(userId).catch(() => null);

      if (!member) {
        return interaction.reply({
          content: "لم أتمكن من العثور على العضو.",
          ephemeral: true
        });
      }

      if (accepted) {
        const roleId = db.config?.memberRoleId;

        if (roleId) {
          await member.roles.add(roleId);
        }
      }

      await interaction.update({
        embeds: [
          makeEmbed(
            accepted ? "تم قبول التفعيل" : "تم رفض التفعيل",
            `العضو: <@${userId}>\nبواسطة: <@${interaction.user.id}>`
          )
        ],
        components: []
      });

      await member.send(
        accepted
          ? "تم قبول طلب تفعيلك في LIGHTING TOWN."
          : "نعتذر، تم رفض طلب تفعيلك في LIGHTING TOWN."
      ).catch(() => {});
    }
  } catch (error) {
    console.error("Activation error:", error);

    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: "حدث خطأ أثناء معالجة الطلب.",
        ephemeral: true
      }).catch(() => {});
    }
  }
});

// تشغيل البوت
client.once("ready", async () => {
  console.log(`LIGHTING TOWN BOT online: ${client.user.tag}`);

  try {
    await registerCommands();
    console.log("تم تسجيل أوامر LIGHTING TOWN.");
  } catch (error) {
    console.error("Command registration error:", error);
  }
});

client.login(TOKEN);
