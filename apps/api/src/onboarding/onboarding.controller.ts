import { Controller, Post, Get, Body, Param, UsePipes } from '@nestjs/common';
import {
  OnboardingService,
  ZodValidationPipe,
  basicInfoSchema,
  screeningSchema,
  planSchema,
} from '@app/onboarding';

@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Post('basic-info')
  @UsePipes(new ZodValidationPipe(basicInfoSchema))
  async postBasicInfo(@Body() body: any) {
    const session = await this.onboardingService.saveBasicInfo(body);
    return { userId: session!.id, currentStep: session!.currentStep, status: session!.status };
  }

  @Post(':userId/screening')
  @UsePipes(new ZodValidationPipe(screeningSchema))
  async postScreening(@Param('userId') userId: string, @Body() body: any) {
    const { conditions, diabetesControlled, recentCardiacEvent } = body;
    const session = await this.onboardingService.saveScreening(
      userId,
      conditions,
      diabetesControlled,
      recentCardiacEvent
    );
    return {
      isEligible: session.isEligible,
      status: session.status,
      currentStep: session.currentStep,
    };
  }

  @Get('plans')
  getPlans() {
    return this.onboardingService.getAvailablePlans();
  }

  @Post(':userId/plan')
  @UsePipes(new ZodValidationPipe(planSchema))
  async postPlan(@Param('userId') userId: string, @Body() body: any) {
    const session = await this.onboardingService.savePlan(userId, body.planId);
    return { currentStep: session.currentStep };
  }

  @Post(':userId/submit')
  async submit(@Param('userId') userId: string) {
    const session = await this.onboardingService.submit(userId);
    return { status: session.status, message: 'Subscription confirmed', plan: session.plan };
  }

  @Get(':userId/progress')
  async getProgress(@Param('userId') userId: string) {
    const session = await this.onboardingService.getProgress(userId);
    return session;
  }
}
