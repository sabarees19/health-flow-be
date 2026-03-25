import { Module } from '@nestjs/common';
import { CoreModule } from '@app/core';
import { OnboardingModule } from '@app/onboarding';
import { OnboardingController } from './onboarding/onboarding.controller';

@Module({
  imports: [CoreModule, OnboardingModule],
  controllers: [OnboardingController],
})
export class AppModule {}
