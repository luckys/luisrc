// Browser model of one in-memory writer and one follower; full snapshots only.
export function createReplicaPair() {
  let primary = {version:0,value:'pending'}, follower = {...primary};
  const messages=[];
  return {
    write(value) {
      if (!['packed','shipped'].includes(value) || messages.length >= 8) throw new Error('invalid_write');
      primary={version:primary.version+1,value}; messages.push({...primary});
      return {...primary};
    },
    deliver(index) {
      if (!Number.isInteger(index) || index<0 || index>=messages.length) throw new Error('invalid_index');
      const [message]=messages.splice(index,1);
      if(message.version>follower.version) follower=message;
    },
    read(min=0) {return follower.version<min ? null : {...follower}},
    snapshot() {return {primary:{...primary},follower:{...follower},messages:messages.map(x=>({...x}))}}
  };
}
