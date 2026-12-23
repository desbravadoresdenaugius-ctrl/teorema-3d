using System;
using Teorema3D.Core;
using UnityEngine;

namespace Teorema3D.Combat
{
    /// <summary>
    /// Unified 3D fighter controller driven by normalized (0..1) animation event timelines.
    /// Bridges gameplay combat state directly to Unity Animator crossfades (Tripo auto-rigged GLBs).
    /// </summary>
    [RequireComponent(typeof(BeatEmUpMotor3D))]
    public class FighterController3D : MonoBehaviour
    {
        [Header("Identity")]
        public HeroId HeroId = HeroId.Grace;
        public TeamFaction Faction = TeamFaction.Heroes;
        public DefenseType DefenseStyle = DefenseType.DodgeRoll;
        public float MaxHp = 120f;
        public float BaseAtk = 16f;
        public float MaxSpecial = 100f;

        [Header("Animation & Combat")]
        public Animator SkeletalAnimator;
        public CombatVolume3D HitVolume;
        public HeroAnimationSet3D AnimationSet;

        public float CurrentHp { get; private set; }
        public float CurrentSpecial { get; private set; }
        public FighterState3D State { get; private set; } = FighterState3D.Idle;
        public int ComboStep { get; private set; }
        public bool IsKO => State == FighterState3D.KO;
        public bool IsInvulnerable { get; private set; }
        public NormalizedActionClock ActionClock { get; } = new NormalizedActionClock();

        public event Action<FighterController3D, DamagePayload3D> OnDamaged;
        public event Action<FighterController3D> OnKO;
        public event Action<FighterController3D, AnimationEventClip3D, int> OnHitLanded;

        private BeatEmUpMotor3D _motor;
        private Vector3 _bufferedMoveDir;
        private bool _attackBuffered;
        private float _stateTimer;
        private FighterController3D _grabbedTarget;

        private void Awake()
        {
            _motor = GetComponent<BeatEmUpMotor3D>();
            if (HitVolume == null) HitVolume = GetComponent<CombatVolume3D>();
            CurrentHp = MaxHp;
            CurrentSpecial = 60f;
        }

        public void SetMoveInput(Vector3 worldPlanarDir)
        {
            _bufferedMoveDir = worldPlanarDir;
        }

        public void RequestJump()
        {
            if (State == FighterState3D.Idle || State == FighterState3D.Move)
            {
                _motor.Jump();
                State = FighterState3D.Jump;
                PlayAnimatorClip("Jump", 0.06f);
            }
        }

        public void RequestAttack()
        {
            if (IsKO || State == FighterState3D.Hitstun || State == FighterState3D.Knockdown || State == FighterState3D.Getup)
                return;

            if (!_motor.IsGrounded && State == FighterState3D.Jump)
            {
                StartClipAction(FighterState3D.AirAttack, AnimationSet.airAttack);
                return;
            }

            if (State == FighterState3D.AttackCombo)
            {
                if (ActionClock.CanCancel && ComboStep < 3)
                {
                    ComboStep++;
                    StartClipAction(FighterState3D.AttackCombo, AnimationSet.GetComboStep(ComboStep));
                }
                else
                {
                    _attackBuffered = true;
                }
                return;
            }

            if (State == FighterState3D.Idle || State == FighterState3D.Move)
            {
                ComboStep = 1;
                StartClipAction(FighterState3D.AttackCombo, AnimationSet.combo1);
            }
        }

        public void RequestSpecial()
        {
            if (IsKO || AnimationSet == null) return;
            float cost = Mathf.Max(20f, AnimationSet.special.specialCost);
            if (CurrentSpecial < cost) return;
            if (State != FighterState3D.Idle && State != FighterState3D.Move && !(State == FighterState3D.AttackCombo && ActionClock.CanCancel))
                return;

            CurrentSpecial = Mathf.Max(0f, CurrentSpecial - cost);
            StartClipAction(FighterState3D.Special, AnimationSet.special);
        }

        public void RequestDefense()
        {
            if (IsKO || State == FighterState3D.Hitstun || State == FighterState3D.Knockdown) return;
            if (State == FighterState3D.Idle || State == FighterState3D.Move || (State == FighterState3D.AttackCombo && ActionClock.CanCancel))
            {
                StartClipAction(FighterState3D.Defense, AnimationSet.defense);
                if (DefenseStyle == DefenseType.DodgeRoll)
                {
                    Vector3 rollDir = _bufferedMoveDir.sqrMagnitude > 0.01f ? _bufferedMoveDir.normalized : transform.forward;
                    transform.rotation = Quaternion.LookRotation(rollDir, Vector3.up);
                    _motor.ApplyImpulse(rollDir, AnimationSet.defense.lungeSpeed, 0f);
                }
            }
        }

        public void RequestGrabAndThrow()
        {
            if (IsKO || State != FighterState3D.Idle && State != FighterState3D.Move) return;

            Collider[] hits = Physics.OverlapSphere(transform.position + transform.forward * 1.15f + Vector3.up * 0.9f, 1.35f);
            foreach (var col in hits)
            {
                var other = col.GetComponent<FighterController3D>();
                if (other == null || other.Faction == Faction || other.IsKO || other.State == FighterState3D.Knockdown)
                    continue;

                _grabbedTarget = other;
                other.State = FighterState3D.Grabbed;
                StartClipAction(FighterState3D.Grabbing, AnimationSet.grabThrow);
                return;
            }
        }

        private void StartClipAction(FighterState3D nextState, AnimationEventClip3D clip)
        {
            State = nextState;
            _attackBuffered = false;
            HitVolume?.ResetSwing();
            ActionClock.Start(clip);
            PlayAnimatorClip(clip.clipName, clip.blendInSec);
        }

        private void PlayAnimatorClip(string clipName, float blendSec)
        {
            if (SkeletalAnimator != null && !string.IsNullOrEmpty(clipName))
            {
                SkeletalAnimator.CrossFadeInFixedTime(clipName, Mathf.Max(0.02f, blendSec));
            }
        }

        public void ReceiveDamage(DamagePayload3D payload)
        {
            if (IsKO || IsInvulnerable) return;

            if (State == FighterState3D.Defense && DefenseStyle != DefenseType.DodgeRoll)
            {
                // Guard / Arcane Shield mitigates 80% damage and grants bonus special
                CurrentHp = Mathf.Max(1f, CurrentHp - payload.Damage * 0.2f);
                CurrentSpecial = Mathf.Min(MaxSpecial, CurrentSpecial + 10f);
                ActionClock.TriggerHitstop(0.05f);
                _motor.ApplyImpulse(payload.Direction, payload.KnockbackHorizontal * 0.35f, 0f);
                return;
            }

            CurrentHp = Mathf.Max(0f, CurrentHp - payload.Damage);
            OnDamaged?.Invoke(this, payload);
            _motor.ApplyImpulse(payload.Direction, payload.KnockbackHorizontal, payload.KnockbackVertical);
            ActionClock.TriggerHitstop(payload.HitstopSeconds);

            if (CurrentHp <= 0f)
            {
                State = FighterState3D.KO;
                PlayAnimatorClip("KO", 0.08f);
                OnKO?.Invoke(this);
                return;
            }

            if (payload.TriggersKnockdown)
            {
                State = FighterState3D.Knockdown;
                _stateTimer = 0.72f;
                PlayAnimatorClip("Knockdown", 0.06f);
            }
            else
            {
                State = FighterState3D.Hitstun;
                _stateTimer = 0.26f;
                PlayAnimatorClip("Hitstun", 0.04f);
            }
        }

        private void Update()
        {
            float dt = Time.deltaTime;
            bool finished = ActionClock.Tick(dt, out bool inHitstop);

            if (SkeletalAnimator != null)
            {
                SkeletalAnimator.speed = inHitstop ? 0f : 1f;
            }
            if (inHitstop) return;

            IsInvulnerable = (State == FighterState3D.Defense && DefenseStyle == DefenseType.DodgeRoll && ActionClock.IsHitboxActive)
                             || State == FighterState3D.Getup;

            switch (State)
            {
                case FighterState3D.Idle:
                case FighterState3D.Move:
                    if (_bufferedMoveDir.sqrMagnitude > 0.001f)
                    {
                        State = FighterState3D.Move;
                        _motor.Move360(_bufferedMoveDir, 1f, dt);
                    }
                    else
                    {
                        State = FighterState3D.Idle;
                        _motor.ApplyIdlePhysics(dt);
                    }
                    CurrentSpecial = Mathf.Min(MaxSpecial, CurrentSpecial + 3.5f * dt);
                    break;

                case FighterState3D.Jump:
                    _motor.Move360(_bufferedMoveDir, 0.9f, dt);
                    if (_motor.IsGrounded) State = FighterState3D.Idle;
                    break;

                case FighterState3D.AttackCombo:
                case FighterState3D.AirAttack:
                case FighterState3D.Special:
                    _motor.Move360(transform.forward, ActionClock.CurrentClip.lungeSpeed / Mathf.Max(1f, _motor.WalkSpeed) * (ActionClock.IsHitboxActive ? 1f : 0.2f), dt);
                    if (ActionClock.IsHitboxActive && HitVolume != null)
                    {
                        var clip = ActionClock.CurrentClip;
                        int hits = HitVolume.EvaluateConeAndSphere(gameObject, Faction, clip.rangeMeters, clip.angleDeg, new DamagePayload3D
                        {
                            Damage = BaseAtk * clip.damageMult,
                            KnockbackHorizontal = clip.knockback3D.horizontal,
                            KnockbackVertical = clip.knockback3D.vertical,
                            HitstopSeconds = clip.hitstopSec,
                            TriggersKnockdown = clip.knockdown,
                            IsSpecial = State == FighterState3D.Special
                        });
                        if (hits > 0)
                        {
                            ActionClock.TriggerHitstop(clip.hitstopSec);
                            CurrentSpecial = Mathf.Min(MaxSpecial, CurrentSpecial + hits * 8f);
                            OnHitLanded?.Invoke(this, clip, hits);
                        }
                    }

                    if (_attackBuffered && State == FighterState3D.AttackCombo && ActionClock.CanCancel && ComboStep < 3)
                    {
                        ComboStep++;
                        StartClipAction(FighterState3D.AttackCombo, AnimationSet.GetComboStep(ComboStep));
                        break;
                    }

                    if (finished)
                    {
                        State = FighterState3D.Idle;
                        ComboStep = 0;
                    }
                    break;

                case FighterState3D.Grabbing:
                    _motor.ApplyIdlePhysics(dt);
                    if (_grabbedTarget != null && ActionClock.IsHitboxActive)
                    {
                        var clip = ActionClock.CurrentClip;
                        _grabbedTarget.State = FighterState3D.Thrown;
                        _grabbedTarget.GetComponent<BeatEmUpMotor3D>()?.LaunchAsThrown(
                            transform.forward,
                            clip.knockback3D.horizontal,
                            clip.knockback3D.vertical,
                            Faction,
                            BaseAtk * 1.4f
                        );
                        _grabbedTarget = null;
                        ActionClock.TriggerHitstop(clip.hitstopSec);
                    }
                    if (finished) State = FighterState3D.Idle;
                    break;

                case FighterState3D.Defense:
                    _motor.ApplyIdlePhysics(dt);
                    if (finished) State = FighterState3D.Idle;
                    break;

                case FighterState3D.Hitstun:
                case FighterState3D.Knockdown:
                case FighterState3D.Getup:
                    _motor.ApplyIdlePhysics(dt);
                    _stateTimer -= dt;
                    if (_stateTimer <= 0f)
                    {
                        if (State == FighterState3D.Knockdown)
                        {
                            State = FighterState3D.Getup;
                            _stateTimer = 0.35f;
                            PlayAnimatorClip("Getup", 0.06f);
                        }
                        else
                        {
                            State = FighterState3D.Idle;
                        }
                    }
                    break;

                case FighterState3D.Thrown:
                case FighterState3D.KO:
                    _motor.ApplyIdlePhysics(dt);
                    break;
            }
        }
    }
}
