import { Injectable } from '@nestjs/common';

type Condition = 'Diabetes' | 'High Blood Pressure' | 'Sleep Apnea' | 'Heart Disease' | 'None of the above';

export interface EligibilityResult {
  eligible: boolean;
  reason?: string;
}

@Injectable()
export class EligibilityService {
  evaluateEligibility(
    conditions: Condition[],
    diabetesControlled: boolean | null,
    recentCardiacEvent: boolean | null
  ): EligibilityResult {
    if (conditions.includes('Diabetes') && diabetesControlled === false) {
      return { eligible: false, reason: 'Uncontrolled diabetes' };
    }

    if (conditions.includes('Heart Disease') && recentCardiacEvent === true) {
      return { eligible: false, reason: 'Cardiac event within last 12 months' };
    }

    const comboConditions: Condition[] = ['Diabetes', 'High Blood Pressure', 'Sleep Apnea'];
    if (comboConditions.every((c) => conditions.includes(c))) {
      return { eligible: false, reason: 'Combination of Diabetes, High Blood Pressure, and Sleep Apnea' };
    }

    return { eligible: true };
  }
}
