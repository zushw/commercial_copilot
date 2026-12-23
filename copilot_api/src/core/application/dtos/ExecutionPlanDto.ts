/** What a question needs before it can be answered. */
export interface ExecutionPlan {
  needsData: boolean;
  needsDocuments: boolean;
  needsInsights: boolean;
  /** Asks about another manager, all managers or the whole company. */
  beyondPortfolio?: boolean;
}
