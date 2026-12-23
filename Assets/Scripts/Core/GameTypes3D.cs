using System;
using UnityEngine;

namespace Teorema3D.Core
{
    public enum HeroId
    {
        Grace,
        Cedrico,
        Barbarof,
        Bendigo,
        Slibibi,
        R4,
        R4Tychaelos,
        Kleiton,
        Arannis,
        Kellen
    }

    public enum DefenseType
    {
        DodgeRoll,     // Grace, Slibibi
        ArcaneShield,  // Cédrico (D&D Shield)
        GuardParry     // Barbarof, Bendigo, R4
    }

    public enum FighterState3D
    {
        Idle,
        Move,
        Jump,
        AttackCombo,
        AirAttack,
        Special,
        Grabbing,
        Grabbed,
        Thrown,
        Defense,
        Hitstun,
        Knockdown,
        Getup,
        KO
    }

    public enum AnimationPhase
    {
        Startup,
        Active,
        Recovery
    }

    public enum TeamFaction
    {
        Heroes,
        Enemies,
        Neutral
    }

    [Serializable]
    public struct KnockbackVector3D
    {
        public float horizontal;
        public float vertical;
    }

    [Serializable]
    public struct DamagePayload3D
    {
        public float Damage;
        public Vector3 Origin;
        public Vector3 Direction;
        public float KnockbackHorizontal;
        public float KnockbackVertical;
        public float HitstopSeconds;
        public bool TriggersKnockdown;
        public bool TriggersGrab;
        public bool IsSpecial;
        public TeamFaction SourceFaction;
        public GameObject SourceObject;
    }

    [Serializable]
    public struct HeroDimensions3D
    {
        public float heightMeters;
        public float radiusMeters;
        public float reachMeters;
    }

    [Serializable]
    public struct HeroMovementConfig3D
    {
        public float walkSpeed;
        public float sprintSpeed;
        public float jumpVelocity;
        public float gravity;
        public float turnSpeedDeg;
    }

    [Serializable]
    public struct HeroStats3D
    {
        public float hp;
        public float atk;
        public float spd;
        public float mag;
        public float specialMax;
    }

    [Serializable]
    public struct TripoAssetMeta
    {
        public string conceptArt;
        public string glbPath;
        public string tripoPrompt;
        public float targetHeightMeters;
    }
}
