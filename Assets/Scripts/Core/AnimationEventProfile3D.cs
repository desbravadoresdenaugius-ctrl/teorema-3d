using System;
using UnityEngine;

namespace Teorema3D.Core
{
    /// <summary>
    /// Normalized (0..1) event-driven animation timing profile.
    /// Completely eliminates 2D sprite frame-count coupling: both Unity Animator
    /// and Three.js AnimationTimeline3D read the exact same normalized windows.
    /// </summary>
    [Serializable]
    public struct AnimationEventClip3D
    {
        public string clipName;
        public float durationSec;
        public float blendInSec;
        [Range(0f, 1f)] public float hitboxStart;
        [Range(0f, 1f)] public float hitboxEnd;
        [Range(0f, 1f)] public float comboCancelStart;
        public float hitstopSec;
        public float damageMult;
        public float rangeMeters;
        public float angleDeg;
        public KnockbackVector3D knockback3D;
        public float lungeSpeed;
        public bool canGrab;
        public bool knockdown;
        public float specialCost;

        public AnimationPhase EvaluatePhase(float normalizedTime)
        {
            if (normalizedTime < hitboxStart) return AnimationPhase.Startup;
            if (normalizedTime <= hitboxEnd) return AnimationPhase.Active;
            return AnimationPhase.Recovery;
        }

        public bool IsHitboxActive(float normalizedTime)
        {
            return normalizedTime >= hitboxStart && normalizedTime <= hitboxEnd;
        }

        public bool CanCancelIntoNext(float normalizedTime)
        {
            return normalizedTime >= comboCancelStart;
        }
    }

    [Serializable]
    public class HeroAnimationSet3D
    {
        public AnimationEventClip3D combo1;
        public AnimationEventClip3D combo2;
        public AnimationEventClip3D combo3;
        public AnimationEventClip3D airAttack;
        public AnimationEventClip3D special;
        public AnimationEventClip3D defense;
        public AnimationEventClip3D grabThrow;

        public AnimationEventClip3D GetComboStep(int step)
        {
            switch (step)
            {
                case 1: return combo1;
                case 2: return combo2;
                default: return combo3;
            }
        }
    }

    /// <summary>
    /// Lightweight runtime clock that advances an action in normalized [0, 1] time,
    /// pausing cleanly during hitstop without drifting frame-dependent state.
    /// </summary>
    public sealed class NormalizedActionClock
    {
        public AnimationEventClip3D CurrentClip { get; private set; }
        public float NormalizedTime { get; private set; }
        public float ElapsedSeconds { get; private set; }
        public bool IsPlaying { get; private set; }
        public float HitstopRemaining { get; private set; }

        public AnimationPhase CurrentPhase => CurrentClip.EvaluatePhase(NormalizedTime);
        public bool IsHitboxActive => IsPlaying && CurrentClip.IsHitboxActive(NormalizedTime);
        public bool CanCancel => IsPlaying && CurrentClip.CanCancelIntoNext(NormalizedTime);

        public void Start(AnimationEventClip3D clip)
        {
            CurrentClip = clip;
            ElapsedSeconds = 0f;
            NormalizedTime = 0f;
            IsPlaying = true;
            HitstopRemaining = 0f;
        }

        public void TriggerHitstop(float seconds)
        {
            HitstopRemaining = Mathf.Max(HitstopRemaining, seconds);
        }

        public void Stop()
        {
            IsPlaying = false;
            NormalizedTime = 0f;
            ElapsedSeconds = 0f;
            HitstopRemaining = 0f;
        }

        /// <returns>True if the clip completed on this tick.</returns>
        public bool Tick(float deltaTime, out bool inHitstop)
        {
            if (HitstopRemaining > 0f)
            {
                HitstopRemaining = Mathf.Max(0f, HitstopRemaining - deltaTime);
                inHitstop = true;
                return false;
            }

            inHitstop = false;
            if (!IsPlaying) return false;

            float duration = Mathf.Max(0.05f, CurrentClip.durationSec);
            ElapsedSeconds += deltaTime;
            NormalizedTime = Mathf.Clamp01(ElapsedSeconds / duration);

            if (NormalizedTime >= 1f)
            {
                IsPlaying = false;
                return true;
            }

            return false;
        }
    }
}
