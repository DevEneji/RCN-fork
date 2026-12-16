'use strict';

/**
 * Prisma Seed Script
 * Creates realistic development data without real personal information.
 * Run: npm run db:seed
 */

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Database seeding is disabled in production. Use a controlled administrator bootstrap procedure.');
  }
  console.log('🌱  Seeding database...');

  const saltRounds = 12;
  const defaultPassword = await bcrypt.hash('Password123!', saltRounds);

  const seededUsers = [
    {
      email: 'superadmin@church.org',
      role: 'SUPER_ADMIN',
      firstName: 'Super',
      lastName: 'Admin',
      phone: '+2340000000001',
      gender: 'MALE',
    },
    {
      email: 'admin@church.org',
      role: 'ADMIN',
      firstName: 'Admin',
      lastName: 'User',
      phone: '+2340000000002',
      gender: 'MALE',
    },
    {
      email: 'pastor@church.org',
      role: 'PASTOR',
      firstName: 'John',
      lastName: 'Shepherd',
      phone: '+2340000000003',
      gender: 'MALE',
    },
    {
      email: 'worker@church.org',
      role: 'WORKER',
      firstName: 'Mary',
      lastName: 'Worker',
      phone: '+2340000000004',
      gender: 'FEMALE',
    },
  ];

  const createdUsers = {};

  for (const user of seededUsers) {
    const created = await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: {
        email: user.email,
        passwordHash: defaultPassword,
        role: user.role,
        isActive: true,
        isEmailVerified: true,
        profile: {
          create: {
            firstName: user.firstName,
            lastName: user.lastName,
            phone: user.phone,
            gender: user.gender,
          },
        },
      },
    });

    createdUsers[user.email] = created;
  }

  // ─── REGULAR MEMBERS ────────────────────────────────────────
  const memberEmails = [
    { email: 'alice@church.org', first: 'Alice', last: 'Faithful', gender: 'FEMALE' },
    { email: 'bob@church.org', first: 'Bob', last: 'Steadfast', gender: 'MALE' },
    { email: 'carol@church.org', first: 'Carol', last: 'Grace', gender: 'FEMALE' },
  ];

  for (const m of memberEmails) {
    await prisma.user.upsert({
      where: { email: m.email },
      update: {},
      create: {
        email: m.email,
        passwordHash: defaultPassword,
        role: 'MEMBER',
        isActive: true,
        isEmailVerified: true,
        profile: {
          create: {
            firstName: m.first,
            lastName: m.last,
            phone: `+234000000000${memberEmails.indexOf(m) + 3}`,
            gender: m.gender,
          },
        },
      },
    });
  }

  // ─── MEMBER RECORDS ─────────────────────────────────────────
  const profiles = await prisma.profile.findMany({ take: 5 });
  let memberNum = 1;
  for (const profile of profiles) {
    const existing = await prisma.member.findUnique({ where: { profileId: profile.id } });
    if (!existing) {
      await prisma.member.create({
        data: {
          profileId: profile.id,
          memberNumber: `RCN${String(memberNum++).padStart(4, '0')}`,
          status: 'ACTIVE',
          joinedDate: new Date('2023-01-01'),
        },
      });
    }
  }

  // ─── DEPARTMENTS ─────────────────────────────────────────────
  const departments = [
    { name: 'Choir', description: 'Music and worship ministry' },
    { name: 'Ushering', description: 'Church ushering and hospitality' },
    { name: 'Technical', description: 'Audio-visual and media team' },
    { name: 'Welfare', description: 'Member care and welfare' },
    { name: 'Youth', description: 'Youth ministry' },
  ];

  for (const dept of departments) {
    await prisma.department.upsert({
      where: { name: dept.name },
      update: {},
      create: dept,
    });
  }

  const adminUser = createdUsers['admin@church.org'];
  const pastorUser = createdUsers['pastor@church.org'];

  // ─── EVENTS ──────────────────────────────────────────────────
  await prisma.event.createMany({
    skipDuplicates: true,
    data: [
      {
        title: 'Sunday Service',
        description: 'Weekly Sunday worship service',
        startDate: new Date('2026-11-03T09:00:00Z'),
        endDate: new Date('2026-11-03T12:00:00Z'),
        location: 'Main Auditorium',
        status: 'PUBLISHED',
        createdById: adminUser.id,
      },
      {
        title: 'Mid-week Bible Study',
        description: 'Wednesday evening Bible study',
        startDate: new Date('2026-11-06T18:00:00Z'),
        endDate: new Date('2026-11-06T20:00:00Z'),
        location: 'Fellowship Hall',
        status: 'PUBLISHED',
        createdById: adminUser.id,
      },
      {
        title: 'Annual Thanksgiving Service',
        description: 'End-of-year thanksgiving celebration',
        startDate: new Date('2026-12-25T09:00:00Z'),
        location: 'Main Auditorium',
        status: 'DRAFT',
        createdById: adminUser.id,
      },
    ],
  });

  // ─── ANNOUNCEMENTS ───────────────────────────────────────────
  await prisma.announcement.createMany({
    skipDuplicates: true,
    data: [
      {
        title: 'Welcome to Our Church App',
        body: 'We are excited to launch our new church management platform. Stay connected and informed!',
        status: 'PUBLISHED',
        publishedAt: new Date(),
        createdById: adminUser.id,
      },
      {
        title: 'Youth Camp Registration Open',
        body: 'Registration for the annual youth camp is now open. Contact the Youth department for details.',
        status: 'PUBLISHED',
        publishedAt: new Date(),
        expiresAt: new Date('2026-12-01'),
        createdById: adminUser.id,
      },
    ],
  });

  // ─── SERMONS ─────────────────────────────────────────────────
  await prisma.sermon.createMany({
    skipDuplicates: true,
    data: [
      {
        title: 'Walking in Faith',
        preacher: 'Pastor John Shepherd',
        sermonDate: new Date('2026-10-20'),
        series: 'Faith Series',
        description: 'An inspiring message about walking by faith and not by sight.',
        status: 'PUBLISHED',
        transcriptionStatus: 'PENDING',
        createdById: pastorUser.id,
      },
      {
        title: 'The Power of Prayer',
        preacher: 'Pastor John Shepherd',
        sermonDate: new Date('2026-10-13'),
        series: 'Prayer Series',
        description: 'Understanding the power and importance of a consistent prayer life.',
        status: 'PUBLISHED',
        transcriptionStatus: 'PENDING',
        createdById: pastorUser.id,
      },
    ],
  });

  // ─── FIRST TIMERS ─────────────────────────────────────────────
  await prisma.firstTimer.createMany({
    skipDuplicates: true,
    data: [
      {
        firstName: 'David',
        lastName: 'Newcomer',
        phone: '+2340000000099',
        email: 'david.new@example.com',
        serviceDate: new Date('2026-10-27'),
        status: 'NEW',
      },
      {
        firstName: 'Sarah',
        lastName: 'Visitor',
        phone: '+2340000000088',
        serviceDate: new Date('2026-10-27'),
        status: 'CONTACTED',
      },
    ],
  });

  console.log('✅  Database seeded successfully!');
  console.log('');
  console.log('Seed credentials:');
  console.log('  superadmin@church.org / Password123! (SUPER_ADMIN)');
  console.log('  admin@church.org      / Password123! (ADMIN)');
  console.log('  pastor@church.org     / Password123! (PASTOR)');
  console.log('  worker@church.org     / Password123! (WORKER)');
  console.log('  alice@church.org      / Password123! (MEMBER)');
}

main()
  .catch((e) => {
    console.error('❌  Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
