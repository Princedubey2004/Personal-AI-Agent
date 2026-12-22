import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';

// Load .env.local for seeding
import { config } from 'dotenv';
config({ path: '.env.local' });

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🌱 Seeding database...');

  // Create demo user
  const hashedPassword = await bcrypt.hash('password123', 12);
  
  const user = await prisma.user.upsert({
    where: { email: 'demo@neuradocs.ai' },
    update: {},
    create: {
      name: 'Prince Dubey',
      email: 'demo@neuradocs.ai',
      password: hashedPassword,
      linkedinUrl: 'https://linkedin.com/in/princedubey',
      githubUrl: 'https://github.com/princedubey',
    },
  });

  console.log('✅ Created user:', user.email);

  // Create sample resumes
  const backendResume = await prisma.resume.create({
    data: {
      userId: user.id,
      title: 'Backend Engineer Resume',
      category: 'BACKEND',
      description: 'Focused on Node.js, Go, and PostgreSQL',
      isDefault: true,
      versions: {
        create: {
          versionNumber: 1,
          label: 'v1 — Original',
          pdfFilePath: '/uploads/resumes/sample-backend.pdf',
          fileName: 'backend-resume.pdf',
          isOriginal: true,
        },
      },
    },
  });

  const aiResume = await prisma.resume.create({
    data: {
      userId: user.id,
      title: 'AI/ML Engineer Resume',
      category: 'AI',
      description: 'Machine learning focus with PyTorch and TensorFlow',
      versions: {
        create: {
          versionNumber: 1,
          label: 'v1 — Original',
          pdfFilePath: '/uploads/resumes/sample-ai.pdf',
          fileName: 'ai-resume.pdf',
          isOriginal: true,
        },
      },
    },
  });

  console.log('✅ Created resumes');

  // Create sample jobs
  const googleJob = await prisma.job.create({
    data: {
      userId: user.id,
      companyName: 'Google',
      role: 'Senior Backend Engineer',
      jobUrl: 'https://careers.google.com',
      source: 'LinkedIn',
      status: 'ACTIVE',
      location: 'Bengaluru, India (Hybrid)',
      salaryRange: '₹40–60 LPA',
      description:
        'We are looking for a Senior Backend Engineer to join our Core Infra team...',
    },
  });

  const stripeJob = await prisma.job.create({
    data: {
      userId: user.id,
      companyName: 'Stripe',
      role: 'Software Engineer — Payments',
      source: 'Referral',
      status: 'ACTIVE',
      location: 'Remote',
      salaryRange: '$150K–$200K',
    },
  });

  const microsoftJob = await prisma.job.create({
    data: {
      userId: user.id,
      companyName: 'Microsoft',
      role: 'AI Platform Engineer',
      source: 'Company Site',
      status: 'CLOSED',
      location: 'Hyderabad, India',
    },
  });

  console.log('✅ Created jobs');

  // Create sample applications
  await prisma.application.createMany({
    data: [
      {
        userId: user.id,
        jobId: googleJob.id,
        resumeId: backendResume.id,
        status: 'INTERVIEW',
        notes: 'Phone screen passed. Technical round scheduled.',
        appliedAt: new Date('2026-06-01'),
      },
      {
        userId: user.id,
        jobId: stripeJob.id,
        resumeId: backendResume.id,
        status: 'APPLIED',
        notes: 'Referral from John Doe.',
        appliedAt: new Date('2026-06-05'),
      },
      {
        userId: user.id,
        jobId: microsoftJob.id,
        resumeId: aiResume.id,
        status: 'REJECTED',
        appliedAt: new Date('2026-05-20'),
      },
    ],
  });

  console.log('✅ Created applications');
  console.log('\n🎉 Seed complete!');
  console.log('   Email: demo@neuradocs.ai');
  console.log('   Password: password123');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
