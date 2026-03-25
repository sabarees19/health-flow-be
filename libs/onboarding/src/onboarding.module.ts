import { Module } from '@nestjs/common';
import { CoreModule } from '@app/core';
import { OnboardingService } from './onboarding.service';
import { EligibilityService } from './eligibility.service';

@Module({
  imports: [CoreModule],
  providers: [OnboardingService, EligibilityService],
  exports: [OnboardingService, EligibilityService],
})
export class OnboardingModule {}
