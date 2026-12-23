/** What a question needs before it can be answered. */
export interface ExecutionPlan {
  needsData: boolean;
  needsDocuments: boolean;
  needsInsights: boolean;
  /** Clearly asks only about the person's own portfolio ("my customers"). */
  onlyOwnPortfolio?: boolean;
}
