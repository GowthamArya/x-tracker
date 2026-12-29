export interface TripMemberShareItem {
  expenseId: number;
  description: string;
  expenseDate: string;
  totalAmount: number;
  shareAmount: number;
}

export interface TripMemberBalance {
  tripMemberId: number;
  name: string;
  totalPaid: number;
  totalShare: number;
  balance: number;
  isCurrentUser: boolean;
  /** The expenses that make up this member's share. */
  items?: TripMemberShareItem[];
}

export interface TripDebt {
  fromTripMemberId: number;
  fromTripMemberName: string;
  toTripMemberId: number;
  toTripMemberName: string;
  amount: number;
  isFromCurrentUser: boolean;
  isToCurrentUser: boolean;
}

export interface TripBalancesSummary {
  balances: TripMemberBalance[];
  debts: TripDebt[];
}
