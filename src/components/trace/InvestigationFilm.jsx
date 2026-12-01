import {useMemo} from 'react';
import {layout} from '@/lib/trace-layout';
import TraceInstrument from '@/components/trace/TraceInstrument';
export default function InvestigationFilm({view}){
 const base=useMemo(()=>layout(view.rows,view.root,false),[view.rows,view.root]);
 return <div className="my-4 relative"><TraceInstrument base={base} view={view} className="neuron-summary" label="Observed transfer summary"/></div>;
}