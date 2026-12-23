/** Model metadata shown in the shell. Values are updated by the training pipeline. */
export const MODEL_INFO = {
  id: "sountkyi-earthnet-v1",
  name: "SountKyi EarthNet v1",
  dataset: "ERA5 climate, USGS earthquakes, VIIRS fire and Myanmar geography",
  task: "One multi-task neural network → crop condition, yield, pest and six hazards",
} as const;
