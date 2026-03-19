import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Clean up existing data (child tables first to avoid FK issues)
  await prisma.emailToken.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.book.deleteMany();
  await prisma.user.deleteMany();

  // Create admin user
  const adminPassword = await bcrypt.hash('admin123', 10);
  const admin = await prisma.user.create({
    data: {
      name: 'Admin User',
      email: 'admin@example.com',
      password: adminPassword,
      role: 'admin',
      isEmailVerified: true,
    },
  });
  console.log(`Created admin user: ${admin.email}`);

  // Create normal user
  const userPassword = await bcrypt.hash('user123', 10);
  const user = await prisma.user.create({
    data: {
      name: 'Test User',
      email: 'user@example.com',
      password: userPassword,
      role: 'user',
      isEmailVerified: true,
    },
  });
  console.log(`Created regular user: ${user.email}`);

  // Seed sample books
  const books = await Promise.all([
    prisma.book.create({
      data: {
        title: 'Clean Code',
        author: 'Robert C. Martin',
        description: 'A handbook of agile software craftsmanship that teaches how to write clean, maintainable code.',
        isbn: '978-0132350884',
        genre: 'Programming',
        publishedAt: '2008',
      },
    }),
    prisma.book.create({
      data: {
        title: 'The Pragmatic Programmer',
        author: 'Andrew Hunt & David Thomas',
        description: 'From journeyman to master. A classic guide to software development practices.',
        isbn: '978-0135957059',
        genre: 'Programming',
        publishedAt: '2019',
      },
    }),
    prisma.book.create({
      data: {
        title: 'Design Patterns',
        author: 'Erich Gamma, Richard Helm, Ralph Johnson, John Vlissides',
        description: 'Elements of reusable object-oriented software. The Gang of Four classic.',
        isbn: '978-0201633610',
        genre: 'Software Engineering',
        publishedAt: '1994',
      },
    }),
    prisma.book.create({
      data: {
        title: 'JavaScript: The Good Parts',
        author: 'Douglas Crockford',
        description: 'Most programming languages contain good and bad parts, but JavaScript has more than its share of the bad.',
        isbn: '978-0596517748',
        genre: 'Programming',
        publishedAt: '2008',
      },
    }),
    prisma.book.create({
      data: {
        title: 'You Don\'t Know JS Yet',
        author: 'Kyle Simpson',
        description: 'A deep dive into the core mechanisms of JavaScript.',
        isbn: '978-1491904244',
        genre: 'Programming',
        publishedAt: '2020',
      },
    }),
  ]);
  console.log(`Created ${books.length} sample books`);

  console.log('Seeding completed!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
