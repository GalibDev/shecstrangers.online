import {MatchShard as Base} from '../worker/index'
export {default} from './runtime'

// Test entry only. Drop the warm map before each event, using real workerd attachments.
export class MatchShard extends Base {
  override webSocketMessage(ws:WebSocket,data:string|ArrayBuffer) {
    this.restoreSockets()
    return super.webSocketMessage(ws,data)
  }
}
