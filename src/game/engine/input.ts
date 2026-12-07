/**
 * 《潮蝕協議》統一輸入中樞（held 持續鍵 + justPressed 單幀觸發 + 跳躍預輸入緩衝）
 */
export class InputHub {
  private held = new Set<string>();
  private justPressed = new Set<string>();
  private jumpBufferSec = 0;
  private jumpReleasedThisFrame = false;
  private virtualMoveX = 0;
  private virtualMoveZ = 0;

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (!this.held.has(code)) {
      this.justPressed.add(code);
      if (code === 'Space') {
        this.jumpBufferSec = 0.13; // 0.13s 跳躍緩衝
      }
    }
    this.held.add(code);
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }
    const code = e.code;
    if (code === 'Space' && this.held.has('Space')) {
      this.jumpReleasedThisFrame = true;
    }
    this.held.delete(code);
  };

  private readonly onBlur = () => {
    this.clearAll();
  };

  private readonly onVisibility = () => {
    if (document.hidden) this.clearAll();
  };

  public attach() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  public detach() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  public clearAll() {
    this.held.clear();
    this.justPressed.clear();
    this.jumpBufferSec = 0;
    this.jumpReleasedThisFrame = false;
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
  }

  /** 行動端虛擬搖桿寫入（-1..1，z = -1 代表螢幕向上推） */
  public setVirtualMove(x: number, z: number) {
    const len = Math.hypot(x, z);
    if (len > 1) {
      this.virtualMoveX = x / len;
      this.virtualMoveZ = z / len;
    } else {
      this.virtualMoveX = x;
      this.virtualMoveZ = z;
    }
  }

  /** 行動端跳躍鍵按下／放開 */
  public triggerVirtualJump() {
    this.jumpBufferSec = 0.13;
  }

  public releaseVirtualJump() {
    this.jumpReleasedThisFrame = true;
  }

  /** 行動端職業主動技能鍵觸發 */
  public triggerVirtualSkill() {
    this.justPressed.add('ShiftLeft');
  }

  public tickTimers(dt: number) {
    if (this.jumpBufferSec > 0) {
      this.jumpBufferSec = Math.max(0, this.jumpBufferSec - dt);
    }
  }

  public endFrame() {
    this.justPressed.clear();
    this.jumpReleasedThisFrame = false;
  }

  public isHeld(code: string): boolean {
    return this.held.has(code);
  }

  public consumeJustPressed(code: string): boolean {
    if (this.justPressed.has(code)) {
      this.justPressed.delete(code);
      return true;
    }
    return false;
  }

  public hasJumpBuffered(): boolean {
    return this.jumpBufferSec > 0;
  }

  public consumeJumpBuffer() {
    this.jumpBufferSec = 0;
  }

  public wasJumpReleased(): boolean {
    return this.jumpReleasedThisFrame;
  }

  public getMoveAxis(): { x: number; z: number } {
    let x = this.virtualMoveX;
    let z = this.virtualMoveZ;
    if (this.held.has('KeyA') || this.held.has('ArrowLeft')) x -= 1;
    if (this.held.has('KeyD') || this.held.has('ArrowRight')) x += 1;
    if (this.held.has('KeyW') || this.held.has('ArrowUp')) z -= 1;
    if (this.held.has('KeyS') || this.held.has('ArrowDown')) z += 1;
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }
}
