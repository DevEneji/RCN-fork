'use strict';

const { prisma } = require('../../config/database');
const { NotFoundError } = require('../../errors/AppError');
const { getPagination, buildOrderBy } = require('../../utils/query');

async function listDonations(query) {
  const { page, limit, skip } = getPagination(query);
  const orderBy = buildOrderBy(query.sort, ['createdAt', 'amount'], 'createdAt', 'desc');

  const where = {};
  if (query.status) where.status = query.status;
  if (query.purpose) where.purpose = { contains: query.purpose, mode: 'insensitive' };
  if (query.from || query.to) {
    where.createdAt = {};
    if (query.from) where.createdAt.gte = new Date(query.from);
    if (query.to) where.createdAt.lte = new Date(query.to);
  }

  const [donations, total] = await Promise.all([
    prisma.donation.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: { transaction: { select: { providerReference: true, status: true } } },
    }),
    prisma.donation.count({ where }),
  ]);

  return { donations, total, page, limit };
}

async function getDonationById(id) {
  const donation = await prisma.donation.findUnique({
    where: { id },
    include: { transaction: true },
  });
  if (!donation) throw new NotFoundError('Donation');
  return donation;
}

module.exports = { listDonations, getDonationById };
