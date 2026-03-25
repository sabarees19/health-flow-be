import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import * as dotenv from 'dotenv';
import { OnboardingSession, OnboardingSessionSchema } from './schemas/onboarding-session.schema';

dotenv.config();

const uri = process.env.MONGO_URI;
if (!uri) {
  console.warn('MONGO_URI is not defined in environment variables');
}

@Global()
@Module({
  imports: [
    MongooseModule.forRoot(uri || 'mongodb://localhost/wellness_db'),
    MongooseModule.forFeature([
      { name: OnboardingSession.name, schema: OnboardingSessionSchema },
    ]),
  ],
  exports: [MongooseModule],
})
export class CoreModule {}
