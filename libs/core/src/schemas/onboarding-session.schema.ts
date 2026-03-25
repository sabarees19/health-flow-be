import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export enum Status {
  IN_PROGRESS = 'IN_PROGRESS',
  INELIGIBLE = 'INELIGIBLE',
  SUBMITTED = 'SUBMITTED',
}

@Schema({ timestamps: true })
export class OnboardingSession extends Document {
  @Prop()
  name?: string;

  @Prop({ unique: true, sparse: true })
  email?: string;

  @Prop()
  age?: number;

  @Prop()
  country?: string;

  @Prop([String])
  conditions: string[];

  @Prop({ type: Boolean })
  diabetesControlled?: boolean | null;

  @Prop({ type: Boolean })
  recentCardiacEvent?: boolean | null;

  @Prop({ type: Boolean })
  isEligible?: boolean | null;

  @Prop()
  plan?: string;

  @Prop()
  planName?: string;

  @Prop()
  planAmount?: number;

  @Prop({ default: 1 })
  currentStep: number;

  @Prop({ enum: Status, default: Status.IN_PROGRESS })
  status: Status;
}

export const OnboardingSessionSchema = SchemaFactory.createForClass(OnboardingSession);
