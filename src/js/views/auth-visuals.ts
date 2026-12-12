/** UI-only interactions for the login and registration views. */
export function initAuthVisualEffects(): void {
  document.querySelectorAll<HTMLElement>("[data-auth-scene]").forEach((scene) => {
    const handleMouseMove = (event: MouseEvent): void => {
      const bounds = scene.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width;
      const y = (event.clientY - bounds.top) / bounds.height;

      scene.style.setProperty("--auth-parallax-x", `${((x - 0.5) * 18).toFixed(1)}px`);
      scene.style.setProperty("--auth-parallax-y", `${((y - 0.5) * 14).toFixed(1)}px`);
      scene.style.setProperty("--auth-spot-x", `${(x * 100).toFixed(1)}%`);
      scene.style.setProperty("--auth-spot-y", `${(y * 100).toFixed(1)}%`);
    };

    const resetParallax = (): void => {
      scene.style.setProperty("--auth-parallax-x", "0px");
      scene.style.setProperty("--auth-parallax-y", "0px");
    };

    scene.addEventListener("mousemove", handleMouseMove);
    scene.addEventListener("mouseleave", resetParallax);
  });

  document.querySelectorAll<HTMLElement>("[data-auth-tilt]").forEach((card) => {
    const handleMouseMove = (event: MouseEvent): void => {
      const bounds = card.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width;
      const y = (event.clientY - bounds.top) / bounds.height;
      const rotateY = (x - 0.5) * 5;
      const rotateX = (0.5 - y) * 4;

      card.style.setProperty("--auth-tilt-x", `${rotateX.toFixed(2)}deg`);
      card.style.setProperty("--auth-tilt-y", `${rotateY.toFixed(2)}deg`);
      card.style.setProperty("--auth-pointer-x", `${(x * 100).toFixed(1)}%`);
      card.style.setProperty("--auth-pointer-y", `${(y * 100).toFixed(1)}%`);
    };

    const resetTilt = (): void => {
      card.style.setProperty("--auth-tilt-x", "0deg");
      card.style.setProperty("--auth-tilt-y", "0deg");
    };

    card.addEventListener("mousemove", handleMouseMove);
    card.addEventListener("mouseleave", resetTilt);
  });

  document
    .querySelectorAll<HTMLButtonElement>("[data-password-toggle]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        const inputId = button.dataset.passwordToggle;
        const input = inputId
          ? document.getElementById(inputId)
          : null;
        if (!(input instanceof HTMLInputElement)) return;

        const isVisible = input.type === "password";
        input.type = isVisible ? "text" : "password";
        button.setAttribute(
          "aria-label",
          isVisible ? "Sembunyikan password" : "Tampilkan password",
        );
        button.setAttribute("aria-pressed", String(isVisible));
      });
    });

  document
    .querySelectorAll<HTMLButtonElement>("[data-password-info-trigger]")
    .forEach((button) => {
      const container = button.closest<HTMLElement>(".auth-password-info");
      const popoverId = button.getAttribute("aria-controls");
      const popover = popoverId
        ? document.getElementById(popoverId)
        : null;
      if (!container || !popover) return;

      let isPinnedOpen = false;
      const setOpen = (isOpen: boolean): void => {
        popover.classList.toggle("is-open", isOpen);
        popover.setAttribute("aria-hidden", String(!isOpen));
        button.setAttribute("aria-expanded", String(isOpen));
      };

      container.addEventListener("mouseenter", () => setOpen(true));
      container.addEventListener("mouseleave", () => {
        if (!isPinnedOpen) setOpen(false);
      });
      button.addEventListener("focus", () => setOpen(true));
      button.addEventListener("click", () => {
        isPinnedOpen = !isPinnedOpen;
        setOpen(isPinnedOpen);
      });
      container.addEventListener("focusout", (event) => {
        if (
          !isPinnedOpen &&
          event.relatedTarget instanceof Node &&
          !container.contains(event.relatedTarget)
        ) {
          setOpen(false);
        }
      });
      document.addEventListener("click", (event) => {
        if (event.target instanceof Node && !container.contains(event.target)) {
          isPinnedOpen = false;
          setOpen(false);
        }
      });
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          isPinnedOpen = false;
          setOpen(false);
        }
      });
    });

  document
    .querySelectorAll<HTMLInputElement>("#register-password")
    .forEach((input) => {
      const meter = document.querySelector<HTMLElement>(
        `[data-password-strength="${input.id}"]`,
      );
      const label = meter?.querySelector<HTMLElement>(".auth-strength-label");
      if (!meter || !label) return;

      input.addEventListener("input", () => {
        const password = input.value;
        if (!password) {
          meter.dataset.strength = "0";
          meter.setAttribute("aria-label", "Kekuatan password: belum diisi");
          label.textContent = "Kekuatan password";
          return;
        }

        const strength = Math.max(
          1,
          Math.min(
            4,
            Number(password.length >= 8) +
              Number(/[a-z]/.test(password) && /[A-Z]/.test(password)) +
              Number(/\d/.test(password)) +
              Number(/[^A-Za-z0-9]/.test(password)),
          ),
        );
        const descriptions = ["", "Lemah", "Cukup", "Kuat", "Sangat kuat"];
        const description = descriptions[strength];
        meter.dataset.strength = String(strength);
        meter.setAttribute("aria-label", `Kekuatan password: ${description}`);
        label.textContent = description;
      });
    });

  document.querySelectorAll<HTMLButtonElement>(".auth-submit").forEach((button) => {
    button.addEventListener("click", (event) => {
      const bounds = button.getBoundingClientRect();
      const diameter = Math.max(bounds.width, bounds.height) * 1.8;
      const x = event.clientX ? event.clientX - bounds.left : bounds.width / 2;
      const y = event.clientY ? event.clientY - bounds.top : bounds.height / 2;

      button.style.setProperty("--auth-ripple-x", `${x}px`);
      button.style.setProperty("--auth-ripple-y", `${y}px`);
      button.style.setProperty("--auth-ripple-size", `${diameter}px`);
      button.classList.remove("is-rippling");
      void button.offsetWidth;
      button.classList.add("is-rippling");
    });
  });
}
