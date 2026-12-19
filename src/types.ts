export type Severity='Critical'|'High'|'Medium'|'Low'
export type Status='Open'|'Investigating'|'Resolved'
export interface Incident{id:string;title:string;description:string;service:string;severity:Severity;status:Status;error_message:string;root_cause?:string;resolution?:string;failed_attempts?:string;lessons_learned?:string;notes?:string;source?:'Sample'|'User';created_at:string;updated_at:string}
