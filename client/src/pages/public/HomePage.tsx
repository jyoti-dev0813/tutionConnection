import { useQuery } from "@tanstack/react-query";
import gsap from "gsap";
import { ArrowRight, BookOpen, ShieldCheck, UserRoundCheck } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { api } from "@/services/api";

export function HomePage() {
  const heroRef = useRef<HTMLDivElement>(null);
  const subjectsQuery = useQuery({
    queryKey: ["subjects"],
    queryFn: async () => {
      const response = await api.get<{ subjects: Array<{ id: string; name: string; description: string }> }>("/catalog/subjects");
      return response.data.subjects;
    },
  });

  useEffect(() => {
    if (!heroRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-hero]", { y: 16, opacity: 0, duration: 0.7, stagger: 0.08, ease: "power2.out" });
    }, heroRef);
    return () => ctx.revert();
  }, []);

  return (
    <div>
      <section ref={heroRef} className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-[1.2fr_0.8fr] md:px-6 md:py-24">
        <div>
          <p data-hero className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">
            The Right Teacher. The Right Learning Journey.
          </p>
          <h1 data-hero className="mt-4 max-w-3xl font-display text-4xl leading-tight text-navy-900 md:text-6xl">
            Find the Right Teacher for Your Child.
          </h1>
          <p data-hero className="mt-6 max-w-2xl text-lg leading-8 text-muted">
            Personalised online learning with qualified teachers, flexible schedules and a learning journey designed around every student's needs.
          </p>
          <div data-hero className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link to="/find-a-teacher">
                Find a Teacher
                <ArrowRight size={18} />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/become-a-teacher">Become a Teacher</Link>
            </Button>
          </div>
        </div>
        <Card data-hero className="bg-navy-900 text-white">
          <p className="text-sm uppercase tracking-[0.16em] text-white/60">How matching works</p>
          <ol className="mt-6 space-y-5 text-sm leading-6 text-white/80">
            <li>1. A parent shares the student's needs and preferred schedule.</li>
            <li>2. TuitionConnect reviews the request and proposes suitable teachers.</li>
            <li>3. An administrator approves the assignment before classes begin.</li>
          </ol>
        </Card>
      </section>

      <section className="mx-auto grid max-w-6xl gap-5 px-4 md:grid-cols-3 md:px-6">
        {[
          { icon: BookOpen, title: "Personalised learning", text: "Requests are shaped around subject, class level and the student's pace." },
          { icon: UserRoundCheck, title: "Reviewed teachers", text: "Teachers submit qualifications for verification before they can be assigned." },
          { icon: ShieldCheck, title: "Supervised matching", text: "Every teacher assignment is approved by an administrator." },
        ].map((item) => (
          <Card key={item.title}>
            <item.icon className="text-blue-700" />
            <CardTitle className="mt-4">{item.title}</CardTitle>
            <CardDescription>{item.text}</CardDescription>
          </Card>
        ))}
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-4 md:px-6">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl text-navy-900">Subjects we support</h2>
            <p className="mt-2 text-muted">The catalogue is loaded from the platform database.</p>
          </div>
          <Button asChild variant="outline">
            <Link to="/subjects">View all subjects</Link>
          </Button>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(subjectsQuery.data ?? []).slice(0, 6).map((subject) => (
            <Card key={subject.id}>
              <CardTitle>{subject.name}</CardTitle>
              <CardDescription>{subject.description}</CardDescription>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
