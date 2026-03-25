import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { OnboardingSession, Status } from '@app/core';
import { EligibilityService } from './eligibility.service';
import { BadRequestError, ForbiddenError, NotFoundError } from './exceptions';


@Injectable()
export class OnboardingService {
  constructor(
    @InjectModel(OnboardingSession.name) 
    private onboardingModel: Model<OnboardingSession>,
    private eligibilityService: EligibilityService
  ) {}

  private readonly plans = [
    {
      id: "monthly",
      name: "Monthly",
      priceDisplay: "$19.99/mo",
      priceAmount: 19.99,
      description: "Flexible month-to-month",
      badge: null
    },
    {
      id: "quarterly",
      name: "Quarterly",
      priceDisplay: "$49.99/qtr",
      priceAmount: 49.99,
      description: "Save 17% vs monthly",
      badge: "Popular"
    },
    {
      id: "annual",
      name: "Annual",
      priceDisplay: "$179.99/yr",
      priceAmount: 179.99,
      description: "Best value — save 25%",
      badge: "Best Value"
    }
  ];

  getAvailablePlans() {
    return this.plans;
  }

  async saveBasicInfo(data: { name: string; email: string; age: number; country: string }) {
    const existingSession = await this.onboardingModel.findOne({ email: data.email });
    
    if (existingSession) {
      if (existingSession.status === Status.SUBMITTED) {
        return existingSession;
      }
      return this.onboardingModel.findOneAndUpdate(
        { email: data.email },
        { ...data, currentStep: Math.max(existingSession.currentStep, 2) },
        { returnDocument: 'after' }
      );
    }

    return this.onboardingModel.create({ ...data, currentStep: 2 });
  }

  async saveScreening(
    userId: string,
    conditions: string[],
    diabetesControlled: boolean | null,
    recentCardiacEvent: boolean | null
  ) {
    const result = this.eligibilityService.evaluateEligibility(
      conditions as any,
      diabetesControlled,
      recentCardiacEvent
    );

    const session = await this.onboardingModel.findByIdAndUpdate(
      userId,
      {
        conditions,
        diabetesControlled,
        recentCardiacEvent,
        isEligible: result.eligible,
        currentStep: result.eligible ? 3 : 2,
        status: result.eligible ? Status.IN_PROGRESS : Status.INELIGIBLE,
      },
      { returnDocument: 'after' }
    );

    if (!session) throw new NotFoundError('Session not found');
    return session;
  }

  async savePlan(userId: string, planId: string) {
    const planDetails = this.plans.find(p => p.id === planId);
    if (!planDetails) throw new BadRequestError('Invalid plan selected');

    const session = await this.onboardingModel.findByIdAndUpdate(
      userId,
      {
        plan: planId,
        planName: planDetails.name,
        planAmount: planDetails.priceAmount,
        currentStep: 4 
      },
      { returnDocument: 'after' }
    );
    if (!session) throw new NotFoundError('Session not found');
    return session;
  }

  async submit(userId: string) {
    const session = await this.onboardingModel.findById(userId);
    if (!session) throw new NotFoundError('Session not found');
    if (!session.isEligible) throw new ForbiddenError('User is not eligible');
    if (!session.plan) throw new BadRequestError('No plan selected');

    session.status = Status.SUBMITTED;
    session.currentStep = 4;
    return session.save();
  }

  async getProgress(userId: string) {
    const session = await this.onboardingModel.findById(userId);
    if (!session) throw new NotFoundError('Session not found');
    return session;
  }
}
