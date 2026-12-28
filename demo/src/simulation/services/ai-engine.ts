import type { OHLCV } from './market-data';
export interface AIPrediction {signal:'BUY'|'SELL'|'HOLD';confidence:number;probability:{buy:number;sell:number;hold:number};technicalScore:number;aiScore:number;sentimentScore:number;riskScore:number;reasons:string[];entryPrice:number;stopLoss:number;takeProfit:number;riskReward:string;llmAnalysis?:null}
const model={train(_d:OHLCV[]){},async predict(data:OHLCV[],_symbol?:string,_timeframe?:string):Promise<AIPrediction>{
 const price=data.at(-1)?.close??100;const prior=data.at(-9)?.close??price;const positive=price>=prior;const signal=positive?'BUY':'SELL';const rate=Math.min(.03,Math.max(.004,Math.abs(price-prior)/price));
 return {signal,confidence:84,probability:{buy:positive?84:10,sell:positive?10:84,hold:6},technicalScore:81,aiScore:83,sentimentScore:50,riskScore:35,reasons:['Synthetic demonstration only; not an AI-generated trading recommendation','Example momentum on fictional market candles','Illustration of model output, not a predicted return'],entryPrice:price,stopLoss:price*(positive?1-rate:1+rate),takeProfit:price*(positive?1+rate*2:1-rate*2),riskReward:'2.0:1',llmAnalysis:null};}};
export function getAIModel(){return model;}
export function resetAIModel(){}
export function getFeatureImportance(){return [{feature:'Momentum (sample)',importance:.36},{feature:'Trend (sample)',importance:.28},{feature:'Volume (sample)',importance:.21},{feature:'Volatility (sample)',importance:.15}];}
